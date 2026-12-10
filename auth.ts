
import NextAuth from 'next-auth';
import Google from 'next-auth/providers/google';
import { randomUUID } from 'crypto';
import { supabaseAdmin } from './src/lib/supabase';

export const {
  handlers,
  auth,
  signIn,
  signOut,
} = NextAuth({
  providers: [Google],

  session: {
    strategy: 'jwt',
  },

  trustHost: true,

  callbacks: {
    async signIn({ user, account, profile }) {
      if (
        account?.provider !== 'google' ||
        !account.providerAccountId ||
        !user.email ||
        profile?.email_verified !== true
      ) {
        return false;
      }

      try {
        const email = user.email.trim().toLowerCase();
        const googleId = account.providerAccountId;

        // 1. Kiểm tra Google ID đã được liên kết chưa
        const { data: linkedCustomer, error: googleError } =
          await supabaseAdmin
            .from('users')
            .select('id, email, status, role, google_id')
            .eq('google_id', googleId)
            .maybeSingle();

        if (googleError) throw googleError;

        if (linkedCustomer) {
          return (
            linkedCustomer.status === 'active' &&
            ['personal', 'b2b'].includes(linkedCustomer.role)
          );
        }

        // 2. Kiểm tra email đã tồn tại trong Supabase chưa
        const { data: existingCustomer, error: emailError } =
          await supabaseAdmin
            .from('users')
            .select('id, email, status, role, google_id')
            .eq('email', email)
            .maybeSingle();

        if (emailError) throw emailError;

        if (existingCustomer) {
          // Không tự động ghi đè liên kết Google khác
          if (existingCustomer.google_id) {
            return false;
          }

          if (
            existingCustomer.status !== 'active' ||
            !['personal', 'b2b'].includes(existingCustomer.role)
          ) {
            return false;
          }

          // Liên kết Google với tài khoản EleGift đã tồn tại
          const { error: updateError } = await supabaseAdmin
            .from('users')
            .update({
              google_id: googleId,
              updated_at: new Date().toISOString(),
            })
            .eq('id', existingCustomer.id);

          if (updateError) throw updateError;

          return true;
        }

        // 3. Tạo tài khoản mới trong Supabase
        const now = new Date().toISOString();

        const { error: insertError } = await supabaseAdmin
          .from('users')
          .insert({
            id: randomUUID(),
            email,
            google_id: googleId,
            full_name: user.name || 'Khách hàng EleGift',
            phone_number: null,
            password_hash: null,
            status: 'active',
            role: 'personal',
            tier: 'Gold',
            accumulated_boxes: 0,
            created_at: now,
            updated_at: now,
          });

        if (insertError) throw insertError;

        return true;
      } catch (error) {
        console.error('Google sign-in Supabase error:', error);
        return false;
      }
    },
  },
});

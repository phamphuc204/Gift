
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '../../../lib/supabase';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const { data, error } = await supabaseAdmin
      .from('users')
      .select('id')
      .limit(1);

    if (error) {
      throw error;
    }

    return NextResponse.json({
      success: true,
      message: 'Kết nối Supabase thành công!',
      tableExists: true,
      table: 'users',
      data: data ?? [],
    });
  } catch (error) {
    console.error('Supabase connection error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'Không thể truy vấn bảng users.',
        error: error instanceof Error
          ? error.message
          : 'Unknown error',
      },
      { status: 500 }
    );
  }
}

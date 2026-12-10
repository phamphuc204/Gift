
import type { UserProfile,CustomerAddress, } from '../domain/types';

export type CustomerStatus = 'active' | 'locked';

export interface CustomerRecord extends UserProfile {
  status: CustomerStatus;
  createdAt: string;
  updatedAt: string;
}

interface CustomerStore {
  customers: Map<string, CustomerRecord>;
  passwordHashes: Map<string, string>;
  googleAccounts: Map<string, string>;
  addresses: Map<string, CustomerAddress>;
}

const globalForCustomers = globalThis as typeof globalThis & {
  customerStore?: CustomerStore;
};

const store: CustomerStore =
  globalForCustomers.customerStore ?? {
    customers: new Map<string, CustomerRecord>(),
    passwordHashes: new Map<string, string>(),
    googleAccounts: new Map<string, string>(),
    addresses: new Map<string, CustomerAddress>(),
  };

globalForCustomers.customerStore = store;

// Đảm bảo các Map luôn tồn tại
if (!(store.passwordHashes instanceof Map)) {
  store.passwordHashes = new Map<string, string>();
}

if (!(store.googleAccounts instanceof Map)) {
  store.googleAccounts = new Map<string, string>();
}

if (!(store.addresses instanceof Map)) {
  store.addresses = new Map<string, CustomerAddress>();
}

// Lấy toàn bộ khách hàng
export function getAllCustomers(): CustomerRecord[] {
  return Array.from(store.customers.values()).sort(
    (a, b) =>
      new Date(b.createdAt).getTime() -
      new Date(a.createdAt).getTime()
  );
}

// Tìm khách hàng theo ID
export function getCustomerById(
  id: string
): CustomerRecord | undefined {
  return store.customers.get(id);
}

// Tìm khách hàng theo email
export function getCustomerByEmail(
  email: string
): CustomerRecord | undefined {
  const normalizedEmail = email.trim().toLowerCase();

  return getAllCustomers().find(
    (customer) =>
      customer.email.toLowerCase() === normalizedEmail
  );
}
export function getCustomerByPhone(phone: string) {
  const normalizedPhone = phone.replace(/[^\d+]/g, '');

  return Array.from(store.customers.values()).find(
    (customer) =>
      customer.phone?.replace(/[^\d+]/g, '') === normalizedPhone
  ) ?? null;
}

// Tìm khách hàng theo Google ID
export function getCustomerByGoogleId(
  googleId: string
): CustomerRecord | undefined {
  const customerId = store.googleAccounts.get(googleId);

  if (!customerId) return undefined;

  return getCustomerById(customerId);
}

// Liên kết Google ID với khách hàng
export function linkGoogleAccount(
  customerId: string,
  googleId: string
): boolean {
  const customer = getCustomerById(customerId);

  if (!customer || customer.status !== 'active') {
    return false;
  }

  const existingCustomerId = store.googleAccounts.get(googleId);

  // Google ID đã thuộc tài khoản khác
  if (existingCustomerId && existingCustomerId !== customerId) {
    return false;
  }

  // Một tài khoản chỉ liên kết với một Google ID
  for (const [existingGoogleId, existingId] of store.googleAccounts) {
    if (existingId === customerId && existingGoogleId !== googleId) {
      return false;
    }
  }

  store.googleAccounts.set(googleId, customerId);

  return true;
}

// Tạo khách hàng
export function createCustomer(
  profile: UserProfile
): CustomerRecord {
  if (getCustomerByEmail(profile.email)) {
    throw new Error('Email khách hàng đã tồn tại.');
  }

  const now = new Date().toISOString();

  const customer: CustomerRecord = {
    ...profile,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };

  store.customers.set(customer.id, customer);

  return customer;
}

// Cập nhật thông tin khách hàng
export function updateCustomer(
  id: string,
  updates: Partial<UserProfile>
): CustomerRecord | undefined {
  const customer = store.customers.get(id);

  if (!customer) return undefined;

  if (
    updates.email &&
    updates.email.toLowerCase() !== customer.email.toLowerCase()
  ) {
    const existing = getCustomerByEmail(updates.email);

    if (existing && existing.id !== id) {
      throw new Error('Email khách hàng đã được sử dụng.');
    }
  }

  const updatedCustomer: CustomerRecord = {
    ...customer,
    ...updates,
    id: customer.id,
    status: customer.status,
    createdAt: customer.createdAt,
    updatedAt: new Date().toISOString(),
  };

  store.customers.set(id, updatedCustomer);

  return updatedCustomer;
}

// Khóa hoặc mở khóa tài khoản
export function updateCustomerStatus(
  id: string,
  status: CustomerStatus
): CustomerRecord | undefined {
  const customer = store.customers.get(id);

  if (!customer) return undefined;

  const updatedCustomer: CustomerRecord = {
    ...customer,
    status,
    updatedAt: new Date().toISOString(),
  };

  store.customers.set(id, updatedCustomer);

  return updatedCustomer;
}

// Xóa khách hàng và dữ liệu xác thực liên quan
export function deleteCustomer(id: string): boolean {
  const deleted = store.customers.delete(id);

  if (!deleted) return false;

  store.passwordHashes.delete(id);

  for (const [googleId, customerId] of store.googleAccounts) {
    if (customerId === id) {
      store.googleAccounts.delete(googleId);
    }
  }
  for (const [addressId, address] of store.addresses) {
    if (address.customerId === id) {
      store.addresses.delete(addressId);
    }
  }

  return true;
}

// Lưu mật khẩu đã mã hóa
export function setCustomerPasswordHash(
  customerId: string,
  passwordHash: string
): void {
  store.passwordHashes.set(customerId, passwordHash);
}

// Lấy mật khẩu đã mã hóa để xác thực
export function getCustomerPasswordHash(
  customerId: string
): string | undefined {
  return store.passwordHashes.get(customerId);
}

// Lấy danh sách địa chỉ của khách hàng
export function getCustomerAddresses(
  customerId: string
): CustomerAddress[] {
  return Array.from(store.addresses.values())
    .filter((address) => address.customerId === customerId)
    .sort((a, b) => {
      // Địa chỉ mặc định luôn hiển thị đầu tiên
      if (a.isDefault !== b.isDefault) {
        return a.isDefault ? -1 : 1;
      }

      return (
        new Date(b.createdAt).getTime() -
        new Date(a.createdAt).getTime()
      );
    });
}

// Lấy một địa chỉ theo ID
export function getCustomerAddressById(
  customerId: string,
  addressId: string
): CustomerAddress | undefined {
  const address = store.addresses.get(addressId);

  if (!address || address.customerId !== customerId) {
    return undefined;
  }

  return address;
}

// Bỏ trạng thái mặc định của tất cả địa chỉ khách hàng
function clearDefaultAddress(customerId: string): void {
  for (const [id, address] of store.addresses) {
    if (address.customerId === customerId && address.isDefault) {
      store.addresses.set(id, {
        ...address,
        isDefault: false,
        updatedAt: new Date().toISOString(),
      });
    }
  }
}

// Thêm địa chỉ mới
export function createCustomerAddress(
  customerId: string,
  data: Omit<
    CustomerAddress,
    'id' | 'customerId' | 'createdAt' | 'updatedAt'
  >
): CustomerAddress {
  if (!getCustomerById(customerId)) {
    throw new Error('Không tìm thấy khách hàng.');
  }

  const existingAddresses = getCustomerAddresses(customerId);
  const shouldBeDefault =
    data.isDefault || existingAddresses.length === 0;

  if (shouldBeDefault) {
    clearDefaultAddress(customerId);
  }

  const now = new Date().toISOString();

  const address: CustomerAddress = {
    ...data,
    id: crypto.randomUUID(),
    customerId,
    isDefault: shouldBeDefault,
    createdAt: now,
    updatedAt: now,
  };

  store.addresses.set(address.id, address);

  return address;
}

// Cập nhật địa chỉ
export function updateCustomerAddress(
  customerId: string,
  addressId: string,
  updates: Partial<
    Omit<
      CustomerAddress,
      'id' | 'customerId' | 'createdAt' | 'updatedAt'
    >
  >
): CustomerAddress | undefined {
  const address = getCustomerAddressById(customerId, addressId);

  if (!address) return undefined;

  if (updates.isDefault === true) {
    clearDefaultAddress(customerId);
  }

  const updatedAddress: CustomerAddress = {
    ...address,
    ...updates,
    id: address.id,
    customerId: address.customerId,
    createdAt: address.createdAt,
    updatedAt: new Date().toISOString(),
  };

  store.addresses.set(addressId, updatedAddress);

  return updatedAddress;
}

// Đặt địa chỉ làm mặc định
export function setDefaultCustomerAddress(
  customerId: string,
  addressId: string
): CustomerAddress | undefined {
  const address = getCustomerAddressById(customerId, addressId);

  if (!address) return undefined;

  clearDefaultAddress(customerId);

  const updatedAddress: CustomerAddress = {
    ...address,
    isDefault: true,
    updatedAt: new Date().toISOString(),
  };

  store.addresses.set(addressId, updatedAddress);

  return updatedAddress;
}

// Xóa địa chỉ
export function deleteCustomerAddress(
  customerId: string,
  addressId: string
): boolean {
  const address = getCustomerAddressById(customerId, addressId);

  if (!address) return false;

  store.addresses.delete(addressId);

  // Nếu xóa địa chỉ mặc định, chọn địa chỉ mới làm mặc định
  if (address.isDefault) {
    const remainingAddresses = getCustomerAddresses(customerId);

    if (remainingAddresses.length > 0) {
      setDefaultCustomerAddress(
        customerId,
        remainingAddresses[0].id
      );
    }
  }

  return true;
}

// Lấy địa chỉ mặc định
export function getDefaultCustomerAddress(
  customerId: string
): CustomerAddress | undefined {
  return getCustomerAddresses(customerId).find(
    (address) => address.isDefault
  );
}
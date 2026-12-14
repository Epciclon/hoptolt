export interface WorkerPermission {
  moduleName: string;
  canCreate: boolean;
  canRead: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

export interface Profile {
  id: string;
  username: string;
  email: string;
  fullName: string;
  activeGalponId: number | null;
  createdAt: string;
  role?: 'owner' | 'worker' | null;
  permissions?: WorkerPermission[];
  assignedCages?: number[];
}

export interface RegisterDto {
  username: string;
  email: string;
  fullName: string;
  password: string;
  confirmPassword: string;
}

export interface LoginDto {
  identifier: string;
  password: string;
}

export interface SyncProfileResponse {
  success: boolean;
  message?: string;
  user: Profile;
}

export interface LoginResponse {
  success: boolean;
  session: {
    access_token: string;
    refresh_token: string;
  };
  user?: {
    id: string;
    email?: string;
    user_metadata?: {
      fullName?: string;
      username?: string;
    };
  };
}

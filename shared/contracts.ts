export const roles = ['owner', 'team_manager', 'editor', 'viewer'] as const;
export type Role = typeof roles[number];
export type Permissions = {
  editAccount: boolean;
  readProduct: boolean;
  createProduct: boolean;
  editProduct: boolean;
  inviteRoles: Role[];
  manageRoles: Role[];
};
export type Profile = { id: string; displayName: string; email: string | null; emailVerified: boolean };
export type Account = { id: string; name: string; role: Role; permissions: Permissions };
export type Invitation = { id: string; accountId: string; accountName: string; role: Role };
export type Session = { user: Profile; accounts: Account[]; activeAccountId: string | null; invitations: Invitation[] };
export type Roster = {
  members: { id: string; displayName: string; role: Role }[];
  invitations: { id: string; email: string; role: Role }[];
};
export type Bootstrap = Session & { chooseInvitation: boolean };

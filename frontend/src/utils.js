export const displayName = (user, { full = false } = {}) => {
  const name = full ? `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() : user.firstName;
  return name || user.username;
};

const roleIds = {
  approved: process.env.ROLE_APPROVED_ID,
  member: process.env.ROLE_MEMBER_ID,
  admins: [
    process.env.ROLE_ADMIN_00_ID,
    process.env.ROLE_ADMIN_01_ID,
    process.env.ROLE_ADMIN_02_ID,
    process.env.ROLE_RECRUITER_ID,
    process.env.ROLE_ADM_ID
  ].filter(Boolean)
};

function hasRole(member, roleId) {
  return Boolean(roleId && member?.roles?.cache?.has(roleId));
}

function isAdmin(member) {
  return roleIds.admins.some((id) => hasRole(member, id));
}

module.exports = { roleIds, hasRole, isAdmin };

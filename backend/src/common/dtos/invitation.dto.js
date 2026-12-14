const toInvitationDTO = (inv) => ({
    id: inv.id,
    galponId: inv.galponId,
    email: inv.email,
    token: inv.token,
    status: inv.status,
    createdAt: inv.createdAt,
    galpon: inv.galpon
        ? { id: inv.galpon.id, name: inv.galpon.name, location: inv.galpon.location }
        : undefined,
    inviter: inv.inviter
        ? { id: inv.inviter.id, fullName: inv.inviter.fullName, username: inv.inviter.username }
        : undefined
});

module.exports = { toInvitationDTO };

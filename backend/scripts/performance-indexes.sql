CREATE INDEX IF NOT EXISTS idx_rabbits_galpon_deleted_created ON public.rabbits ("galponId", "deletedAt", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS idx_rabbits_galpon_race ON public.rabbits ("galponId", "race");
CREATE INDEX IF NOT EXISTS idx_rabbits_galpon_sex ON public.rabbits ("galponId", "sex");
CREATE INDEX IF NOT EXISTS idx_rabbits_galpon_purpose ON public.rabbits ("galponId", "purpose");

CREATE INDEX IF NOT EXISTS idx_races_profile_created ON public.races ("profileId", "createdAt" DESC);

CREATE INDEX IF NOT EXISTS idx_cages_galpon_number ON public.cages ("galponId", "number" DESC);
CREATE INDEX IF NOT EXISTS idx_cages_galpon_status_type ON public.cages ("galponId", "status", "type");

CREATE INDEX IF NOT EXISTS idx_assign_rabbits_cage_status ON public.assign_rabbits ("cageId", "status");
CREATE INDEX IF NOT EXISTS idx_assign_rabbits_rabbit_status ON public.assign_rabbits ("rabbitId", "status");
CREATE INDEX IF NOT EXISTS idx_assign_rabbits_galpon_status ON public.assign_rabbits ("galponId", "status");

CREATE INDEX IF NOT EXISTS idx_reproductions_galpon_status ON public.reproductions ("galponId", "status");
CREATE INDEX IF NOT EXISTS idx_reproductions_galpon_est_birth ON public.reproductions ("galponId", "estimatedBirthDate");

CREATE INDEX IF NOT EXISTS idx_galpones_profile ON public.galpones ("profileId");

CREATE INDEX IF NOT EXISTS idx_notifications_profile_read_created ON public.notifications ("profileId", "read", "createdAt" DESC);

CREATE INDEX IF NOT EXISTS idx_incidents_galpon_status_created ON public.incidents ("galponId", "status", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_profile_galpon ON public.incidents ("profileId", "galponId");

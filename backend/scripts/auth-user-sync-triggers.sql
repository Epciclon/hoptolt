CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_email text;
    v_full_name text;
    v_username text;
BEGIN
    v_email := lower(trim(COALESCE(NEW.email, '')));
    v_full_name := trim(COALESCE(NEW.raw_user_meta_data->>'fullName', ''));
    v_username := lower(trim(COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'username'), ''), split_part(v_email, '@', 1))));

    INSERT INTO public.profiles (
        id,
        email,
        "fullName",
        username,
        "createdAt",
        "updatedAt"
    )
    VALUES (
        NEW.id,
        v_email,
        v_full_name,
        v_username,
        NOW(),
        NOW()
    )
    ON CONFLICT (id) DO NOTHING;

    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION private.handle_user_deleted()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_owned_galpon_ids integer[];
    v_owned_cage_ids integer[];
    v_owned_rabbit_ids integer[];
    v_membership_ids integer[];
BEGIN
    SELECT COALESCE(array_agg(id), '{}'::integer[])
    INTO v_owned_galpon_ids
    FROM public.galpones
    WHERE "profileId" = OLD.id;

    SELECT COALESCE(array_agg(id), '{}'::integer[])
    INTO v_owned_cage_ids
    FROM public.cages
    WHERE "galponId" = ANY(v_owned_galpon_ids);

    SELECT COALESCE(array_agg(id), '{}'::integer[])
    INTO v_owned_rabbit_ids
    FROM public.rabbits
    WHERE "galponId" = ANY(v_owned_galpon_ids);

    UPDATE public.profiles
    SET "activeGalponId" = NULL
    WHERE id = OLD.id OR "activeGalponId" = ANY(v_owned_galpon_ids);

    UPDATE public.incidents
    SET "reviewedBy" = NULL
    WHERE "reviewedBy" = OLD.id;

    DELETE FROM public.incidents
    WHERE "profileId" = OLD.id
       OR "galponId" = ANY(v_owned_galpon_ids)
       OR "cageId" = ANY(v_owned_cage_ids)
       OR "rabbitId" = ANY(v_owned_rabbit_ids);

    DELETE FROM public.feedings
    WHERE "cageId" = ANY(v_owned_cage_ids)
       OR "galponId" = ANY(v_owned_galpon_ids);

    DELETE FROM public.vaccinations
    WHERE "rabbitId" = ANY(v_owned_rabbit_ids)
       OR "galponId" = ANY(v_owned_galpon_ids);

    DELETE FROM public.dewormings
    WHERE "rabbitId" = ANY(v_owned_rabbit_ids)
       OR "galponId" = ANY(v_owned_galpon_ids);

    DELETE FROM public.growths
    WHERE "rabbitId" = ANY(v_owned_rabbit_ids);

    DELETE FROM public.mortalities
    WHERE "profileId" = OLD.id
       OR "rabbitId" = ANY(v_owned_rabbit_ids)
       OR "galponId" = ANY(v_owned_galpon_ids);

    DELETE FROM public.cleanings
    WHERE "profileId" = OLD.id
       OR "cageId" = ANY(v_owned_cage_ids)
       OR "galponId" = ANY(v_owned_galpon_ids);

    DELETE FROM public.genealogies
    WHERE "rabbitId" = ANY(v_owned_rabbit_ids)
       OR "fatherId" = ANY(v_owned_rabbit_ids)
       OR "motherId" = ANY(v_owned_rabbit_ids)
       OR "galponId" = ANY(v_owned_galpon_ids);

    DELETE FROM public.reproductions
    WHERE "femaleId" = ANY(v_owned_rabbit_ids)
       OR "maleId" = ANY(v_owned_rabbit_ids)
       OR "galponId" = ANY(v_owned_galpon_ids);

    DELETE FROM public.assign_rabbits
    WHERE "rabbitId" = ANY(v_owned_rabbit_ids)
       OR "cageId" = ANY(v_owned_cage_ids)
       OR "galponId" = ANY(v_owned_galpon_ids);

    UPDATE public.feedings SET "profileId" = NULL WHERE "profileId" = OLD.id;
    UPDATE public.vaccinations SET "profileId" = NULL WHERE "profileId" = OLD.id;
    UPDATE public.dewormings SET "profileId" = NULL WHERE "profileId" = OLD.id;
    UPDATE public.genealogies SET "profileId" = NULL WHERE "profileId" = OLD.id;
    UPDATE public.reproductions SET "profileId" = NULL WHERE "profileId" = OLD.id;
    UPDATE public.cages SET "profileId" = NULL WHERE "profileId" = OLD.id;
    UPDATE public.rabbits SET "profileId" = NULL WHERE "profileId" = OLD.id;

    DELETE FROM public.rabbits
    WHERE id = ANY(v_owned_rabbit_ids);

    DELETE FROM public.worker_cages
    WHERE "cageId" = ANY(v_owned_cage_ids);

    DELETE FROM public.cages
    WHERE id = ANY(v_owned_cage_ids);

    DELETE FROM public.races
    WHERE "profileId" = OLD.id
       OR "galponId" = ANY(v_owned_galpon_ids);

    SELECT COALESCE(array_agg(id), '{}'::integer[])
    INTO v_membership_ids
    FROM public.farm_members
    WHERE "profileId" = OLD.id
       OR "galponId" = ANY(v_owned_galpon_ids);

    DELETE FROM public.worker_permissions
    WHERE "farmMemberId" = ANY(v_membership_ids);

    DELETE FROM public.worker_cages
    WHERE "farmMemberId" = ANY(v_membership_ids);

    DELETE FROM public.farm_members
    WHERE id = ANY(v_membership_ids);

    DELETE FROM public.invitations
    WHERE "invitedBy" = OLD.id
       OR "galponId" = ANY(v_owned_galpon_ids);

    DELETE FROM public.notifications
    WHERE "profileId" = OLD.id;

    DELETE FROM public.audit_logs
    WHERE "profileId" = OLD.id;

    DELETE FROM public.galpones
    WHERE id = ANY(v_owned_galpon_ids);

    DELETE FROM public.profiles
    WHERE id = OLD.id;

    RETURN OLD;
END;
$function$;

DROP TRIGGER IF EXISTS on_auth_user_deleted ON auth.users;

CREATE TRIGGER on_auth_user_deleted
BEFORE DELETE ON auth.users
FOR EACH ROW
EXECUTE FUNCTION private.handle_user_deleted();

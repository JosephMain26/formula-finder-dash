CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  is_seeded_admin BOOLEAN;
  invite_role TEXT;
  invite_id UUID;
BEGIN
  IF EXISTS (SELECT 1 FROM public.blocked_emails WHERE email = lower(btrim(NEW.email))) THEN
    RAISE EXCEPTION 'This email address is blocked.';
  END IF;

  -- Temporarily invite-only: remove this IF block to reopen sign-up.
  IF NOT EXISTS (SELECT 1 FROM public.admin_seed WHERE lower(email) = lower(NEW.email))
     AND NOT EXISTS (
       SELECT 1 FROM public.pending_invites
       WHERE lower(email) = lower(NEW.email)
         AND accepted_at IS NULL
         AND expires_at > now()
     ) THEN
    RAISE EXCEPTION 'Sign-up is closed. Ask an admin for an invite.';
  END IF;

  INSERT INTO public.profiles (id, email, display_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1))
  );

  SELECT EXISTS (SELECT 1 FROM public.admin_seed WHERE lower(email) = lower(NEW.email))
  INTO is_seeded_admin;

  IF is_seeded_admin THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin');
    RETURN NEW;
  END IF;

  -- Look up open invite by email
  SELECT id, role INTO invite_id, invite_role
  FROM public.pending_invites
  WHERE lower(email) = lower(NEW.email)
    AND accepted_at IS NULL
    AND expires_at > now()
  ORDER BY created_at DESC
  LIMIT 1;

  IF invite_role IS NOT NULL THEN
    -- Only assign if it's a valid app_role enum value; otherwise default to 'user'
    BEGIN
      INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, invite_role::app_role);
    EXCEPTION WHEN invalid_text_representation OR others THEN
      INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user');
    END;

    UPDATE public.pending_invites SET accepted_at = now() WHERE id = invite_id;
  ELSE
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user');
  END IF;

  RETURN NEW;
END;
$function$;
-- Update the handle_new_user function to support multiple admin and family emails
-- Admins and family members can also be set manually via the admin panel

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  -- Add admin email addresses here (comma separated in the array)
  admin_emails TEXT[] := ARRAY['btnelson@gmail.com'];
  -- Add family email addresses here (they can see family-only content)
  family_emails TEXT[] := ARRAY['btnelson@gmail.com'];
  is_admin_user BOOLEAN;
  is_family_user BOOLEAN;
BEGIN
  -- Check if the new user's email is in the admin list
  is_admin_user := NEW.email = ANY(admin_emails);
  
  -- Check if the new user's email is in the family list (admins are also family)
  is_family_user := is_admin_user OR NEW.email = ANY(family_emails);
  
  INSERT INTO public.profiles (id, email, full_name, is_admin, is_family)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NULL),
    is_admin_user,
    is_family_user
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, profiles.full_name),
    -- Don't override existing admin/family status on conflict
    is_admin = profiles.is_admin OR EXCLUDED.is_admin,
    is_family = profiles.is_family OR EXCLUDED.is_family;
  
  RETURN NEW;
END;
$$;

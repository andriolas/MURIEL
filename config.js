// Settings shared by index.html (public profile) and edit.html (owner login).
// Fill these in after creating your Supabase project — see README.md.
// Both values are safe to publish: the "anon public" key only allows what
// the security rules in supabase/setup.sql allow.
window.PET_CONFIG = {
  supabaseUrl:     "https://tkffcaolyaactakdbvmv.supabase.co",
  supabaseAnonKey: "sb_publishable_bf63lH8g0QjkJWQXba77ww_OmWgp1rB",   // publishable key (safe to publish)
  petSlug:         "muriel",    // must match the slug in supabase/setup.sql
  // Shown if the profile can't load (no internet, Supabase down), so a finder can still reach you.
  backupName:      "Kiki",
  backupPhone:     "+1 9175197678",
  // The address alert emails come from. When set, the owner page offers a contact card for it,
  // so phones can treat those emails as VIP. Leave empty to hide the card.
  alertEmail:      "muriel.location.alerts@gmail.com",
};

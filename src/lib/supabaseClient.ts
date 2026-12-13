import {
  supabase,
  isSupabaseConfigured,
  uploadToSupabaseStorage,
  uploadImageToStorage
} from './supabase';

export { supabase, isSupabaseConfigured, uploadToSupabaseStorage, uploadImageToStorage };

export function getSupabaseClient() {
  return isSupabaseConfigured() ? supabase : null;
}

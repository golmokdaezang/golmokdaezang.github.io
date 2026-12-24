window.SUPABASE_URL = "https://ekiilctbzthmcvtjyool.supabase.co";
window.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_bJD3HEz4RQu1xCcQU_85ZQ_XdyNBEt6";

window.marineSignOut = async function (mainClient) {
  return mainClient.auth.signOut();
};
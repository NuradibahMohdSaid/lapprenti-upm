/* i18n.js — English / Bahasa Melayu strings + language context */
import { createContext, useContext } from 'react'

export const I18N = {
  nav_home:["Home","Utama"],nav_about:["About Us","Tentang Kami"],nav_menu:["Menu","Menu"],nav_events:["Events","Acara"],nav_resv:["Reservation","Tempahan"],nav_contact:["Contact","Hubungi"],
  login:["Login","Log Masuk"],find_more:["Find More","Ketahui Lagi"],reserve_now:["Reserve Now","Tempah Sekarang"],scroll_down:["Scroll down","Tatal ke bawah"],book_now:["Book an Event","Tempah Acara"],
  hero_lead:["Exquisite dining experiences and bespoke event catering.","Pengalaman menjamu selera istimewa dan katering acara eksklusif."],
  since:["Since 1989","Sejak 1989"],since_1989:["Since 1989","Sejak 1989"],our_story:["Our Story","Kisah Kami"],
  discover_menu:["Discover Our Menu","Terokai Menu Kami"],view_menu:["View Menu","Lihat Menu"],
  what_we_offer:["What We Offer","Apa Kami Tawarkan"],great_services:["Our Great Services","Perkhidmatan Hebat Kami"],
  svc_events:["Events","Acara"],svc_catering:["Catering","Katering"],
  svc_events_d:["Reserve our elegant hall for weddings, corporate functions, and university occasions.","Tempah dewan elegan kami untuk majlis perkahwinan, korporat dan universiti."],
  svc_catering_d:["Customisable three-course menus prepared and served by our apprentice chefs.","Menu tiga hidangan boleh ubah suai disediakan oleh cef pelatih kami."],
  ev_hall:["Grand hall up to 300 guests with staging and lighting.","Dewan besar sehingga 300 tetamu dengan pentas dan lampu."],
  ev_cat:["On-site or delivered three-course catering packages.","Pakej katering tiga hidangan di lokasi atau penghantaran."],
  discover:["Discover","Terokai"],upcoming:["Upcoming Events","Acara Akan Datang"],join_now:["Join Now","Sertai"],
  ala_carte:["À la Carte","À la Carte"],exquisite_menu:["Exquisite Menu","Menu Istimewa"],menu_sub:["A seasonal selection from our apprentice kitchen.","Pilihan bermusim dari dapur pelatih kami."],
  starters:["Starters","Pembuka Selera"],mains:["Main Courses","Hidangan Utama"],desserts:["Desserts","Pencuci Mulut"],beverages:["Beverages","Minuman"],
  about_p1:["Lapprenti UPM began as a training kitchen at Universiti Putra Malaysia, pairing classical technique with the warmth of Malaysian hospitality. Today our Restaurant division hosts fine dining, bespoke catering, and full event experiences.","Lapprenti UPM bermula sebagai dapur latihan di Universiti Putra Malaysia, menggabungkan teknik klasik dengan kemesraan hospitaliti Malaysia. Kini bahagian Restoran kami menawarkan hidangan istimewa, katering eksklusif dan pengalaman acara lengkap."],
  about_p2:["Our event hall is the heart of every celebration — weddings, corporate luncheons, seminars and family gatherings — supported by apprentice chefs who treat every plate as a craft.","Dewan acara kami adalah nadi setiap sambutan — perkahwinan, jamuan korporat, seminar dan perjumpaan keluarga — disokong cef pelatih yang menganggap setiap hidangan sebagai seni."],
  stat_years:["Years","Tahun"],stat_events:["Events Hosted","Acara Dianjur"],stat_courses:["Course Menus","Hidangan"],
  reserve_eyebrow:["Reserve The Hall","Tempah Dewan"],book_your_event:["Book Your Event","Tempah Acara Anda"],
  resv_lead:["Reserve your event hall now and let us take care of every detail — from menu to décor.","Tempah dewan acara anda sekarang dan biarkan kami uruskan setiap perincian — dari menu ke hiasan."],
  make_resv:["Make the Reservation","Buat Tempahan"],see_avail:["See Availability","Lihat Ketersediaan"],ai_menu_rec:["AI Menu Recommendation","Cadangan Menu AI"],
  secure:["Secure","Sahkan"],your_reservation:["Your Reservation","Tempahan Anda"],
  st_event:["Event Info","Maklumat Acara"],st_package:["Package","Pakej"],st_meal:["Meal","Hidangan"],st_customer:["Customer Info","Maklumat Pelanggan"],st_payment:["Payment","Pembayaran"],
  q_event:["What type of event are you planning?","Apakah jenis acara yang anda rancang?"],
  other_event:["Planning something else? Others","Rancang acara lain? Lain-lain"],f_customevent:["e.g. Retirement Party","cth. Majlis Persaraan"],
  q_package:["Choose your package","Pilih pakej anda"],q_meal:["Select your three-course meal","Pilih hidangan tiga set anda"],
  q_customer:["Tell us about you","Maklumat anda"],q_payment:["Review your booking","Semak tempahan anda"],
  change_event:["Choose a different event","Pilih acara lain"],
  f_eventname:["Event Name","Nama Acara"],f_date:["Event Date","Tarikh Acara"],f_time:["Event Time","Masa Acara"],f_duration:["Duration","Tempoh"],f_guests:["Number of Guests (Pax)","Bilangan Tetamu (Pax)"],f_special:["Special Request (optional)","Permintaan Khas (pilihan)"],
  back:["Back","Kembali"],next:["Next","Seterusnya"],
  per_pax:["per pax","per pax"],
  m_appetizer:["Appetizer","Pembuka"],m_main:["Main Course","Utama"],m_dessert:["Dessert","Pencuci Mulut"],m_drinks:["Drinks","Minuman"],
  choose_one:["Choose one","Pilih satu"],
  summary:["Booking Summary","Ringkasan Tempahan"],sm_event:["Event","Acara"],sm_date:["Date","Tarikh"],sm_guests:["Guests","Tetamu"],sm_package:["Package","Pakej"],sm_total:["Estimated Total","Anggaran Jumlah"],
  f_name:["Full Name","Nama Penuh"],f_phone:["Phone Number","Nombor Telefon"],f_email:["Email Address","Alamat Emel"],f_ic:["IC / Passport No","No. IC / Pasport"],
  need_invoice:["Need a billing invoice?","Perlukan invois bil?"],f_company:["Company / Department","Syarikat / Jabatan"],f_jobid:["Job / Cost Centre ID","ID Pusat Kos"],f_billaddr:["Billing Address","Alamat Bil"],
  confirm_booking:["Confirm Booking","Sahkan Tempahan"],
  pay_at_restaurant:["Pay at the restaurant","Bayar di restoran"],
  pay_at_restaurant_d:["No payment is needed now. Please pay at the restaurant counter on the event day.","Tiada bayaran diperlukan sekarang. Sila bayar di kaunter restoran pada hari acara."],
  agree_policy:["I agree to the reservation and cancellation policy","Saya bersetuju dengan polisi tempahan dan pembatalan"],
  agree_needed:["Please agree to the reservation and cancellation policy first","Sila bersetuju dengan polisi tempahan dan pembatalan dahulu"],
  pay_note:["Payment will be made at the restaurant on the event day.","Bayaran akan dibuat di restoran pada hari acara."],
  confirmed:["Reservation Confirmed!","Tempahan Disahkan!"],
  confirm_msg:["Thank you. A confirmation and reminder will be sent to your phone and email before your event day.","Terima kasih. Pengesahan dan peringatan akan dihantar ke telefon dan emel anda sebelum hari acara."],
  ref_no:["Reference","Rujukan"],new_booking:["Make Another Booking","Buat Tempahan Lain"],
  get_in_touch:["Get In Touch","Hubungi Kami"],contact_us:["Contact Us","Hubungi Kami"],
  contact_sub:["Questions about availability, menus or packages? Reach us directly or ask our assistant.","Soalan tentang ketersediaan, menu atau pakej? Hubungi kami atau tanya pembantu kami."],
  contacts:["Contacts","Hubungan"],working_hours:["Working Hours","Waktu Operasi"],mon_thu:["Monday – Thursday","Isnin – Khamis"],friday:["Friday","Jumaat"],weekend:["Saturday – Sunday","Sabtu – Ahad"],
  send_msg:["Send a Message","Hantar Mesej"],f_msg:["Message","Mesej"],send:["Send Message","Hantar Mesej"],socials:["Socials","Media Sosial"],
  foot_about:["Exquisite dining experiences and bespoke event catering since 1989.","Pengalaman menjamu selera istimewa dan katering acara sejak 1989."],
  foot_rights:["All rights reserved · Prototype (localhost)","Hak cipta terpelihara · Prototaip (localhost)"],
  welcome:["Welcome","Selamat Datang"],login_sub:["Sign in with your email address","Log masuk dengan alamat emel anda"],
  otp_info:["We'll send a 6-digit verification code by email to confirm you're a real person.","Kami akan hantar kod pengesahan 6 digit melalui emel."],
  send_otp:["Send OTP","Hantar OTP"],enter_otp:["Enter the 6-digit code","Masukkan kod 6 digit"],verify:["Verify & Continue","Sahkan & Teruskan"],
  hall_avail:["Hall Availability","Ketersediaan Dewan"],synced:["Synced with Google Calendar · live","Disegerak dengan Google Calendar · langsung"],
  lg_avail:["Available","Tersedia"],lg_booked:["Booked","Ditempah"],lg_pending:["Pending","Menunggu"],
  ai_rec_title:["AI Menu Recommendation","Cadangan Menu AI"],ai_rec_sub:["Tell us your event theme — our AI curates a three-course menu from our database.","Beritahu tema acara anda — AI kami susun menu tiga hidangan."],
  event_theme:["Event Theme","Tema Acara"],get_rec:["Get Recommendation","Dapatkan Cadangan"],
  ai_assistant:["AI Assistant · RAG-powered","Pembantu AI · RAG"],
  use_set:["Use this set","Guna set ini"],
  my_bookings:["My Bookings","Tempahan Saya"],add_gcal:["Add to Google Calendar","Tambah ke Google Calendar"],bk_upcoming:["Upcoming","Akan Datang"],bk_past:["Past","Lepas"],
  no_upcoming:["You have no upcoming bookings yet.","Anda belum ada tempahan akan datang."],no_past:["No past bookings yet.","Tiada tempahan lepas."],
  starts_in:["Starts in","Bermula dalam"],cd_days:["Days","Hari"],cd_hours:["Hours","Jam"],cd_mins:["Mins","Minit"],cd_secs:["Secs","Saat"],
  cancelled:["Cancelled","Dibatalkan"],verified_acc:["Email verified","Emel disahkan"],
  logout:["Log Out","Log Keluar"],signed_out:["Signed out","Berjaya log keluar"],
  ev_back:["Back to events","Kembali ke acara"],ev_not_found:["This event is no longer available.","Acara ini tidak lagi tersedia."],ev_none:["No upcoming events right now — check back soon.","Tiada acara akan datang buat masa ini."],
  ev_by:["By","Oleh"],ev_seats_left:["seats left","tempat lagi"],ev_reserve_by:["Reserve by","Tempah sebelum"],ev_time:["Time","Masa"],ev_venue:["Venue","Tempat"],ev_price:["Price","Harga"],ev_contact:["Contact","Hubungi"],ev_menu:["Menu","Menu"],ev_max:["max","maks"],
  ev_reserve_title:["Reserve your seats","Tempah tempat anda"],ev_dietary:["Dietary needs (optional)","Keperluan diet (pilihan)"],ev_dietary_ph:["No nuts, vegetarian","Tiada kacang, vegetarian"],ev_confirm:["Confirm Reservation","Sahkan Tempahan"],ev_login_confirm:["Sign In to Reserve","Log Masuk untuk Tempah"],
  ev_login_note:["Sign in with your email first, so the reservation appears in My Bookings.","Log masuk dengan emel dahulu supaya tempahan muncul dalam Tempahan Saya."],
  ev_login_first:["Sign in to reserve your seats","Log masuk untuk menempah"],ev_need_name:["Enter your name and phone number","Masukkan nama dan nombor telefon"],ev_failed:["Could not reserve. Try again.","Tempahan gagal. Cuba lagi."],
  ev_reminder_note:["You'll get a reminder email 1 day before the event.","Anda akan terima emel peringatan 1 hari sebelum acara."],
  ev_reserved:["Seats Reserved!","Tempat Ditempah!"],ev_reserved_note:["It's in My Bookings with a countdown, and we'll email a reminder the day before.","Ia ada dalam Tempahan Saya, dan peringatan akan diemel sehari sebelum."],
  ev_closed:["Reservations Closed","Tempahan Ditutup"],ev_over:["This event has already started.","Acara ini telah bermula."],ev_deadline_passed:["The reservation deadline has passed.","Tarikh akhir tempahan telah tamat."],
  ev_full:["All seats have been taken.","Semua tempat telah ditempah."],ev_full_short:["Fully booked","Penuh"]
};

/* Language context: gives every component the current language and t(key) */
export const LangContext = createContext({ lang: 'en', t: k => k })
export const useLang = () => useContext(LangContext)

export function makeT(lang) {
  return k => {
    const e = I18N[k]
    return e ? e[lang === 'en' ? 0 : 1] : k
  }
}

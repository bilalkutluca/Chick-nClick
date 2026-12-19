// The privacy policy and the KVKK notice (GDD §6.5, PBI-33). Plain language, as the design doc asks. The facts in them
// (what is stored, for how long, where) are the facts of the code: the database test `privacy-inventory.int.test.ts`
// lists every column the server has, and the unit test of these texts checks that each stored item is mentioned.
// Change the texts and the test together.

import { GUEST_RETENTION_DAYS } from '@chicken-farm/shared';
import { CONTACT_URL } from './popup-texts';

export interface LegalSection {
  heading: string;
  paragraphs?: readonly string[];
  items?: readonly string[];
}

export interface LegalDocument {
  /** The `?page=` of the document */
  id: 'privacy' | 'kvkk';
  title: string;
  /** The language of the text, for the page and for screen readers */
  lang: 'en' | 'tr';
  updated: string;
  sections: readonly LegalSection[];
}

/**
 * Who reviewed the texts: the course advisor or the university's legal office (PBI-33, acceptance criterion 1).
 * `null` until someone has; the pages then say that they are a draft. Put the name and the date here when it happens.
 */
export const LEGAL_REVIEW: { by: string; on: string } | null = null;

export const DRAFT_NOTICE_EN =
  'This text was written by the team and has not been reviewed by a lawyer or by our course advisor yet.';
export const DRAFT_NOTICE_TR =
  'Bu metni ekip yazdı; henüz bir hukukçu ya da ders danışmanımız tarafından incelenmedi.';

/** The pages of the two documents, as links the menu and the account form share */
export const LEGAL_LINKS = [
  { id: 'privacy', label: 'Privacy policy', href: '?page=privacy' },
  { id: 'kvkk', label: 'KVKK notice (Turkish)', href: '?page=kvkk' },
] as const;

/** What is stored about a player, by name: each one is in both documents (tested) and in the database (tested) */
export const STORED_ITEMS = {
  username: ['username', 'kullanıcı adı'],
  email: ['email', 'e-posta'],
  password: ['password', 'parola'],
  googleId: ['Google account ID', 'Google hesap kimliği'],
  game: ['game data', 'oyun verisi'],
  deviceKey: ['device key', 'cihaz anahtarı'],
  flagLog: ['flag log', 'işaretleme günlüğü'],
  friends: ['friends', 'arkadaş'],
} as const;

export const PRIVACY_POLICY: LegalDocument = {
  id: 'privacy',
  title: 'Privacy policy',
  lang: 'en',
  updated: '21 November 2026',
  sections: [
    {
      heading: 'Who we are',
      paragraphs: [
        "Chick'nClick is a game made by a team of six students for a university course. This page says what the game stores about you, why, where, for how long, and how you can have it deleted.",
        `Questions and requests: write to us on our issue tracker (${CONTACT_URL}). It is public, so do not put personal details in an issue: say that it is a privacy request and how we can reach you.`,
      ],
    },
    {
      heading: 'What we store',
      paragraphs: ['Only the following. We do not ask for your real name or your date of birth.'],
      items: [
        'Your username (accounts that are saved). The leaderboard shows it.',
        'Your email (accounts with a password only). We use it to sign you in and to send a password reset email.',
        'Your password: only a one-way scramble of it (a bcrypt hash). We cannot read your password.',
        'Your Google account ID (if you sign in with Google). Nothing else from Google: not your name, your email or your picture.',
        'Your game data: your eggs, chickens, auto-clickers, upgrades, level, XP, prestige, achievements, counters and settings, and the time of your last save.',
        'A device key: a random key in a cookie that keeps you signed in on this device. We store only its hash. Which game session is the active one is stored too.',
        'Your friends: who you are friends with, and the friend requests that are open (by account, never by email). A friend sees your username, level, prestige count, highest chicken level and number of achievements.',
        'A flag log: when a save looks unusual (for example far more eggs than the rules allow), we write down numbers about it: what the save claimed and what was allowed. No other personal data is in it.',
      ],
    },
    {
      heading: 'What we do not do',
      items: [
        'No advertising, no analytics and no tracking cookies.',
        'We do not sell or give your data to anyone for their own use.',
        'The servers see your IP address when you play. It is used only to limit abuse (for example too many new accounts from one address) and is kept in memory for a short time, not in the database.',
      ],
    },
    {
      heading: 'Why we use it',
      items: [
        'To run the game and to keep your progress when you change device.',
        'To show you on the leaderboard and, later, to let you play with friends.',
        'To let you sign in and to reset your password.',
        'To look at unusual saves, so that cheaters stay off the leaderboard and honest players are not blamed for a mistake in our formulas.',
      ],
    },
    {
      heading: 'Guest accounts',
      paragraphs: [
        `When you open the game it makes a guest account for you, with no username and no email. A guest account that is not opened for ${GUEST_RETENTION_DAYS} days is deleted with its game. Save your account to keep it.`,
      ],
    },
    {
      heading: 'Where it is stored, and who handles it',
      items: [
        'The game and its server run on Render, in Frankfurt, Germany.',
        'The database is on Neon, also in Frankfurt.',
        'Cloudflare passes the traffic to Render and so sees your requests, including your IP address.',
        'Resend sends the password reset email, so it receives your email address then (only if you ask for a reset).',
        'Google is involved only if you choose to sign in with Google.',
        'Your browser also keeps a copy of your game in its local storage, so that the game works when the server is away.',
      ],
    },
    {
      heading: 'The cookie',
      paragraphs: [
        'The game sets one cookie, the device key. It is needed to keep you signed in, is not readable by scripts on the page (HttpOnly) and is sent only to our own address. It lasts up to 400 days and is removed when you delete your account.',
      ],
    },
    {
      heading: 'How long we keep it',
      items: [
        'Your account and game: until you delete the account.',
        `A guest account: ${GUEST_RETENTION_DAYS} days after it was last opened.`,
        'A password reset link: 30 minutes.',
        'A friendship: until you or your friend remove it, or either account is deleted. A friend request: until it is answered, or either account is deleted.',
        'The flag log: until the team has looked at it; when your account is deleted its rows stay without any link to you.',
      ],
    },
    {
      heading: 'Delete your account',
      paragraphs: [
        'In the game, choose "Delete account" and confirm. Your account, your game, your device keys, your friendships and your place on the leaderboard are deleted at once. The rows of the flag log that belonged to you stay, but nothing in them points to you any more. This cannot be undone.',
      ],
    },
    {
      heading: 'Your rights',
      paragraphs: [
        'You can ask what we have stored about you, ask us to correct it, and ask us to delete it. Deleting your account does the last one by itself. For the rest, write to us (see "Who we are"). In Turkey these rights come from the Personal Data Protection Law (KVKK); the KVKK notice has the details, in Turkish.',
      ],
    },
    {
      heading: 'Changes',
      paragraphs: [
        'If we change what the game stores, we change this page first and put the date at the top.',
      ],
    },
  ],
};

export const KVKK_NOTICE: LegalDocument = {
  id: 'kvkk',
  title: 'KVKK Aydınlatma Metni',
  lang: 'tr',
  updated: '21 Kasım 2026',
  sections: [
    {
      heading: 'Veri sorumlusu',
      paragraphs: [
        "Chick'nClick, altı öğrencinin bir üniversite dersi için yaptığı bir oyundur. 6698 sayılı Kişisel Verilerin Korunması Kanunu'nun (KVKK) 10. maddesi gereğince, kişisel verilerinizin işlenmesine ilişkin bilgi bu metinde verilir. Veri sorumlusu oyunu yapan ekiptir.",
        `Bize ulaşmak için herkese açık sorun takipçimize (${CONTACT_URL}) yazabilirsiniz. Orası herkese açık olduğu için kişisel bilgilerinizi yazmayın; bunun bir gizlilik başvurusu olduğunu ve size nasıl ulaşabileceğimizi belirtin.`,
      ],
    },
    {
      heading: 'İşlenen kişisel veriler',
      paragraphs: ['Yalnızca şunlar işlenir. Gerçek adınız ve doğum tarihiniz sorulmaz.'],
      items: [
        'Kullanıcı adı (kaydedilmiş hesaplarda). Sıralama tablosunda görünür.',
        'E-posta (yalnızca parolalı hesaplarda). Giriş için ve parola sıfırlama e-postası göndermek için kullanılır.',
        'Parola: yalnızca geri döndürülemez bir özeti (bcrypt). Parolanızı okuyamayız.',
        'Google hesap kimliği (Google ile girişte). Google’dan başka hiçbir bilgi alınmaz: ad, e-posta ve fotoğraf dahil değildir.',
        'Oyun verisi: yumurtalar, tavuklar, otomatik tıklayıcılar, yükseltmeler, seviye, XP, prestij, başarımlar, sayaçlar, ayarlar ve son kayıt zamanı.',
        'Cihaz anahtarı: bu cihazda oturumunuzu açık tutan rastgele bir anahtar (çerezde). Yalnızca özeti saklanır. Etkin oyun oturumu da saklanır.',
        'Arkadaşlarınız: kiminle arkadaş olduğunuz ve açık arkadaşlık istekleri (hesap olarak, hiçbir zaman e-postayla değil). Bir arkadaşınız kullanıcı adınızı, seviyenizi, prestij sayınızı, ulaştığınız en yüksek tavuk seviyesini ve başarım sayınızı görür.',
        'İşaretleme günlüğü: bir kayıt olağan dışı göründüğünde (örneğin kuralların izin verdiğinden çok fazla yumurta), kaydın ne iddia ettiğini ve neyin izinli olduğunu gösteren sayılar yazılır. Başka kişisel veri içermez.',
        'IP adresi: kötüye kullanımı sınırlamak için kısa süre bellekte tutulur, veritabanına yazılmaz.',
      ],
    },
    {
      heading: 'İşleme amaçları ve hukuki sebepler',
      items: [
        'Oyunu sunmak, ilerlemenizi cihazlar arasında korumak, giriş yapmanızı ve parolanızı sıfırlamanızı sağlamak: sözleşmenin kurulması ve ifası için gerekli olması (KVKK m. 5/2-c).',
        'Sıralama tablosunda göstermek ve ileride arkadaşlarla oynamanızı sağlamak: sözleşmenin ifası (KVKK m. 5/2-c).',
        'Olağan dışı kayıtları incelemek (hileyi önlemek, dürüst oyuncuyu formül hatası yüzünden suçlamamak): veri sorumlusunun meşru menfaati (KVKK m. 5/2-f).',
      ],
    },
    {
      heading: 'Verilerin toplanma yöntemi',
      paragraphs: [
        'Veriler, oyunu açtığınızda ve oynadığınızda otomatik olarak, hesabınızı kaydederken de sizin girdiğiniz bilgilerle toplanır.',
      ],
    },
    {
      heading: 'Verilerin aktarıldığı taraflar ve yurt dışına aktarım',
      paragraphs: [
        'Verileriniz üçüncü kişilere kendi amaçları için verilmez ve satılmaz. Hizmetin çalışması için şu hizmet sağlayıcılar kullanılır; bazıları Türkiye dışındadır:',
      ],
      items: [
        'Render (Frankfurt, Almanya): oyunun ve sunucunun barındırılması.',
        'Neon (Frankfurt, Almanya): veritabanı.',
        'Cloudflare: trafiği Render’a iletir, bu sırada isteklerinizi ve IP adresinizi görür.',
        'Resend: yalnızca parola sıfırlama istediğinizde e-posta adresinize e-posta gönderir.',
        'Google: yalnızca Google ile giriş yapmayı seçerseniz.',
        'Tarayıcınız, sunucu yokken de oynayabilmeniz için oyununuzun bir kopyasını kendi yerel depolamasında tutar.',
      ],
    },
    {
      heading: 'Saklama süresi',
      items: [
        'Hesabınız ve oyununuz: hesabı silene kadar.',
        `Misafir hesap: son açılıştan ${GUEST_RETENTION_DAYS} gün sonra silinir.`,
        'Parola sıfırlama bağlantısı: 30 dakika.',
        'Arkadaşlık: siz ya da arkadaşınız kaldırana veya hesaplardan biri silinene kadar. Arkadaşlık isteği: yanıtlanana ya da hesaplardan biri silinene kadar.',
        'İşaretleme günlüğü: ekip inceleyene kadar; hesabınız silindiğinde satırlar sizinle bağlantısı olmadan kalır.',
      ],
    },
    {
      heading: 'Hesabınızı silme',
      paragraphs: [
        'Oyunda "Delete account" (hesabı sil) seçeneğini seçip onaylayın. Hesabınız, oyununuz, cihaz anahtarlarınız, arkadaşlıklarınız ve sıralama kaydınız hemen silinir. İşaretleme günlüğündeki size ait satırlar kalır, ama artık hiçbiri sizi göstermez. Bu işlem geri alınamaz.',
      ],
    },
    {
      heading: 'Haklarınız (KVKK m. 11)',
      items: [
        'Kişisel verilerinizin işlenip işlenmediğini öğrenme ve işlenmişse buna ilişkin bilgi isteme,',
        'işleme amacını ve amacına uygun kullanılıp kullanılmadığını öğrenme,',
        'yurt içinde ya da yurt dışında verilerin aktarıldığı üçüncü kişileri bilme,',
        'eksik ya da yanlış işlenmişse düzeltilmesini isteme,',
        'silinmesini ya da yok edilmesini isteme (hesabı silmek bunu kendiliğinden yapar),',
        'düzeltme ve silme işlemlerinin verilerin aktarıldığı üçüncü kişilere bildirilmesini isteme,',
        'işlenen verilerin otomatik sistemlerle analiz edilmesi sonucu aleyhinize bir sonuç çıkmasına itiraz etme,',
        'kanuna aykırı işleme nedeniyle zarara uğramanız hâlinde zararın giderilmesini isteme.',
      ],
    },
    {
      heading: 'Başvuru',
      paragraphs: [
        'Haklarınızı kullanmak için bize yazın (yukarıdaki "Veri sorumlusu" bölümüne bakın). Başvurunuzu en geç otuz gün içinde yanıtlamaya çalışırız.',
      ],
    },
  ],
};

export const LEGAL_DOCUMENTS: Readonly<Record<LegalDocument['id'], LegalDocument>> = {
  privacy: PRIVACY_POLICY,
  kvkk: KVKK_NOTICE,
};

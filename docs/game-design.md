# Chick'nClick – Oyun Tasarım ve Proje Dokümanı

## 1. Genel Bakış

Chick'nClick, tek bir tavuk kümesinde geçen, tarayıcıda ve akıllı telefonda oynanan bir idle/clicker oyunudur. Bina ya da tycoon bölümü yoktur; bütün oyun kümesin içinde ilerler. Oyunun dili İngilizcedir; bu doküman Türkçe yazılmıştır ve oyunda görünen metinlerin İngilizce karşılıkları "Oyun içi metinler" bölümünde listelenir.

Oyuncu kümese tıklayarak yumurta kazanır, yumurtayla Seviye 1 tavuk ve otomatik tıklayıcı satın alır. Her tur kümeste tek bir Seviye 1 tavukla başlar. Aynı seviyedeki 3 birimi birleştirerek (merge) yer açar ve daha üretken bir üst seviyeye geçer. Birleştirme ücretsizdir. İlk turda oyuncu birleştirmeyi kendisi yapar ve mekaniği bu sırada öğrenir; daha sonra altın yumurtayla açılan otomatik birleştirme yükseltmeleri bu işi devralır ve geç turlar idle'a döner.

### Ekran düzeni

Oyunun iki düzeni vardır. Hangisinin kullanılacağını tek bir kural belirler: ekran genişliği yüksekliğinden büyükse **yan panel düzeni** (bilgisayar, yatay tablet, yatay telefon), değilse **alt panel düzeni** (dikey telefon, dikey tablet).

**Her iki düzende ortak öğeler:**

- **Üst bilgi çubuğu:** Normal yumurta bakiyesi ve saniyelik gelir, altın yumurta bakiyesi, oyuncu seviyesi ve XP barı. Sağ tarafta iki simge: prestij (prestij yapılabilir hâle gelince vurgulanır) ve menü. Menü; sıralama tablosu, arkadaşlar, başarımlar, hesap ve ayarlar ekranlarını açar. Bu ekranlara nadiren girildiği için panelde sekme olarak yer kaplamazlar. Ayarlar menüsünde ses efektleri ve müzik için ayrı açma/kapama, ipuçlarını kapatma, hesap işlemleri (giriş yap, hesabı kaydet, çıkış yap, hesabı sil) ile gizlilik politikası ve KVKK aydınlatma metni bulunur.
- **Kümes:** Kare bir çitle çevrili tıklama alanı; ekranın en büyük öğesi.
- **Tıklayıcı halkası:** 25 otomatik tıklayıcı yuvası, kümesi çevreleyen bir çemberin üzerinde eşit aralıklarla dizilir; her tıklayıcı kümese bakar. Bir tıklayıcı tıkladığında kümese doğru kısa bir vuruş animasyonu yapar; böylece oyunun idle tarafı her an görünür. Boş yuvalar soluk işaretlerle gösterilir. Bir tıklayıcıya dokunmak Tıklayıcı sekmesini açar.
- **Kombo barı:** Halkanın hemen yanında; oyuncunun gözü tıklarken kümestedir.
- **Yem düğmesi:** Çemberin dışında kalan köşe boşluklarından birinde. Yem etkinken kalan süreyi, bekleme süresindeyken yeni yeme kalan süreyi gösterir; bekleme bitince hafifçe parlar. Dokununca üç yemin bulunduğu küçük bir pencere açılır. Yemlere sekme ayrılmadığı için yem mekaniği kesilirse düzen değişmez.
- **Panel:** Üç sekme vardır.
  - **Tavuk:** Her tavuk seviyesi için bir satır. Satırda o seviyenin görseli, seviye numarası ve kümesteki adedi bulunur.
    - **Seviye 1 satırı** en üsttedir ve yalnızca satın alma içindir: satın alınabilen tek seviye olduğu için ×1 ve Maks düğmeleri yalnızca bu satırdadır. Fiyat düğmenin içinde yazar (oyunda "Buy ×1 · 1.2K"); Maks düğmesinde fiyat yerine kaç tane alınacağı gösterilir ("Max · 38"). Bu satırda Birleştir düğmesi yoktur.
    - **Seviye 2 ve üstündeki her satırın** kendi Birleştir düğmesi vardır ve bu düğme bulunduğu satırın seviyesini üretir. Bir alt seviyeden en az 3 tavuk olduğunda etkinleşir; her basış 3 alt seviye tavuktan o seviyede 1 tavuk üretir. Örneğin kümeste 3 Seviye 1 tavuk olduğunda Seviye 2 satırındaki düğme etkinleşir ve basılınca 1 Seviye 2 tavuk üretilir.
    - Kümes doluluğu (ör. 34/50) sekme başlığında gösterilir.
  - **Tıklayıcı:** Aynı yapıda, 5 satır: Seviye 1 satırı satın alma içindir, Seviye 2–5 satırlarında o seviyeyi üreten Birleştir düğmesi vardır. Yuva doluluğu (ör. 18/25) ve tıklama aralığı sekme başlığında gösterilir.
  - **Yükseltmeler:** 17 temel kalıcı yükseltme ve 3 geç oyun dalının alanlara göre gruplanmış, kaydırılabilir listesi; altın yumurta bakiyesi listenin üstünde.
  - **Görünen satırlar:** Tavuk ve Tıklayıcı sekmelerinde yalnızca bu turda ulaşılmış seviyeler ve bir sonraki kilitli seviye ("?" ile) gösterilir. Erken oyunda panel kısa kalır ve kaydırma gerekmez. Kilitli satırın da Birleştir düğmesi vardır: bir alt seviyeden 3 birim olduğunda etkinleşir ve basılınca yeni seviyeyi açar; seviyenin görseli ortaya çıkar ve altına yeni bir kilitli satır eklenir. Böylece yeni bir seviyeye ulaşmak küçük bir ödül anına dönüşür. Prestijde liste yeniden Seviye 1 ve kilitli Seviye 2'ye döner.
  - **Otomatik birleştirme açıkken:** O sekmedeki Birleştir düğmeleri gizlenir, satırlar yalnızca adetleri gösterir ve sekme başlığında "Otomatik birleştirme açık" etiketi görünür. Yükseltmenin kendisi Yükseltmeler sekmesindedir.

**Yan panel düzeni (bilgisayar / yatay ekran):** Üst çubuk ekranın tam genişliğinde. Sol tarafta kümes, tıklayıcı halkası ve halkanın yanında dikey kombo barı. Sağ tarafta panel; sekmeler panelin üstünde.

**Alt panel düzeni (telefon / dikey ekran):** Üst çubuk iki satıra bölünür. Ortada kümes ve tıklayıcı halkası ekran genişliğini doldurur; kombo barı halkanın altında yataydır. Panel ekranın altındadır ve sekmeler panelin en altında yer alır: başparmağın en kolay ulaştığı yer orasıdır, iOS ve Android uygulamalarında da sekmeler alttadır. Çentik ve alt sistem çubuğu için güvenli alan boşlukları korunur.

**Halkanın telefonda kümese etkisi:** Halka, kümesin çemberin içine sığmasını gerektirir. 380 piksel genişliğindeki bir telefonda kümes halka olmadan yaklaşık 350 piksel olabilecekken halkayla yaklaşık 220 piksele iner; tavuk başına yaklaşık 28–30 piksel kalır. Bu yüzden tavuk seviyeleri ayrıntıdan çok renk ve boyutla ayırt edilebilmelidir. Görev 5'teki "50 tavuğun telefonda ayırt edilebilirliği" testi bu boyutla yapılır.

**Açılır pencereler:** Ekranda kalıcı yeri olmayan, gerektiğinde açılan pencereler: çevrimdışı dönüş özeti, prestij onayı (kazanılacak puan ve sıfırlanacaklar), "oyun başka bir cihazda açıldı" uyarısı, işaretleme bildirimi ve yem seçimi. Misafir hesap hatırlatması üst çubuğun altında ince bir şerit olarak görünür.

**Teknik ayrım:** Kümes ve tıklayıcı halkası Phaser'ın tuvalinde çizilir. Üst çubuk, panel ve açılır pencereler normal HTML/CSS ile yazılır; ekrana uyum sağlama, yazıların netliği ve uzun listelerin kaydırılması HTML'de çok daha kolaydır.

![Ekran düzeni: bilgisayar ve telefon](concept/screen-design.jpeg)

### İlk açılış ve ipuçları

- Oyun ilk açıldığında giriş ekranı gösterilmez; oyuncu doğrudan misafir olarak oynamaya başlar. Daha önce başka bir cihazda oynamış oyuncular için menüde "Giriş yap" seçeneği vardır.
- Oyun zorunlu bir eğitim bölümüyle değil, bağlamsal ipuçlarıyla öğretilir. Her ipucu yalnızca ilgili an geldiğinde ve bir kez gösterilir; gösterilen ipuçları kayıtta işaretlenir ve ayarlardan kapatılabilir:
  1. İlk açılışta kümesin üstünde nabız gibi atan bir el işareti ("Tap the coop") belirir; birkaç tıklamadan sonra kaybolur.
  2. Yumurta ilk tavuğa yettiğinde Seviye 1 satırındaki satın alma düğmesi parlar.
  3. Kümeste ilk kez 3 Seviye 1 tavuk olduğunda Seviye 2 satırındaki Birleştir düğmesi parlar ve kısa bir ipucu çıkar.
  4. Yumurta ilk tıklayıcıya yettiğinde Tıklayıcı sekmesi parlar.
  5. İlk seviye atlanıp ilk altın yumurta kazanıldığında altın yumurtayı ve Yükseltmeler sekmesini anlatan kısa bir pencere açılır.
  6. Prestijin ne olduğu prestij onay penceresinde anlatılır.

### Oyun içi metinler

Oyunun dili İngilizcedir. Bu dokümandaki Türkçe terimlerin oyunda görünecek karşılıkları:

| Doküman | Oyunda |
| --- | --- |
| Normal yumurta / altın yumurta | Eggs / Golden Eggs |
| Tavuk / otomatik tıklayıcı | Chicken / Auto-Clicker |
| Sekmeler: Tavuk, Tıklayıcı, Yükseltmeler | Chickens, Clickers, Upgrades |
| Satın al ×1 / Maks / Birleştir | Buy ×1 / Max / Merge |
| Kombo barı | Combo |
| Kritik vuruş / çift tıklama | Critical Hit / Double Click |
| Yemler: Mısır, Solucan, Gizemli yem | Corn, Worm, Mystery Feed |
| Otomatik birleştirme | Auto-Merge |
| Prestij | Prestige |
| Oyuncu seviyesi / XP | Level / XP |

**Sayı gösterimi:** İngilizce kısaltmalar ve ondalık nokta kullanılır: 1.2K, 3.4M, 5.6B, 7.8T. Tarayıcının biçimlendirmesi (`Intl.NumberFormat`) T'de durup daha büyük sayıları "7800T" diye yazdığı için, bunun üstünde idle oyunlarında yaygın kısaltmalarla devam edilir: Qa, Qi, Sx, Sp, Oc, No, Dc.

- Her kısaltma 1.000'in bir kuvvetinde başlar (K 10³ … Dc 10³³); kısaltmanın önündeki sayı her zaman 1 ile 999,9 arasındadır, yani 7,8 × 10¹⁵ "7.8Qa" olarak yazılır, hiçbir zaman "7800T" olarak yazılmaz.
- En fazla bir ondalık gösterilir ve sayı her zaman aşağı yuvarlanır; sondaki ".0" yazılmaz: 1.299 → "1.2K", 999.999 → "999.9K", 2.500 → "2.5K", 1.000 → "1K". Aşağı yuvarlama, bakiyenin olduğundan büyük görünmesini ve "1000K" gibi yazımları önler. Aynı kural 1.000'in altında da geçerlidir: 1,75 → "1.7".
- 10³⁶ ve üstü bilimsel gösterimle, bir ondalıkla ve aşağı yuvarlanarak yazılır: "1.2e36".
- Prestij çarpanı bir miktar değildir; en fazla üç ondalıkla gösterilir ("×1.75"), 1.000'den itibaren miktar gibi kısaltılır.
- Kural `packages/shared` içindeki `formatAmount` ve `formatMultiplier` fonksiyonlarındadır; istemcide başka bir sayı biçimlendirmesi kullanılmaz (PBI-10, kararlar #219).

### Oyun döngüsü

```mermaid
flowchart LR
  subgraph TUR["Tur: prestijde sıfırlanır"]
    K["Kümese tıkla"] --> Y["Normal yumurta"]
    Y --> S["Seviye 1 tavuk / tıklayıcı satın al"]
    S --> B["3 aynı seviye → 1 üst seviye"]
    B --> T["Tıklama değeri ve tıklayıcı gücü artar"]
    T --> K
    Y --> F["Yem: 60 sn güçlendirme"]
    F --> K
  end
  Y --> XP["XP"]
  XP --> L["Oyuncu seviyesi"]
  L --> G["Altın yumurta"]
  A["Başarımlar"] --> G
  G --> U["Kalıcı yükseltmeler"]
  U --> K
  B --> P{"Bu turda Seviye 6?"}
  P -- "evet" --> PR["Prestij: puan XP'den, çarpan 1 + 0,075 × puan"]
  PR --> TUR
```

Turun içindeki her şey (normal yumurta, tavuklar, tıklayıcılar, alım sayaçları, etkin yem) prestijde sıfırlanır; altın yumurta, kalıcı yükseltmeler, oyuncu seviyesi, XP, prestij puanı ve başarımlar korunur.

## 2. Para Birimleri

Oyunda iki para birimi vardır: normal yumurta tur içindeki bütün alımlarda kullanılır ve prestijde sıfırlanır; altın yumurta ise kalıcı yükseltmeleri alır ve yalnızca ödül olarak kazanılır. Kazanılan her yumurta ayrıca XP sayılır.

| Birim | Nasıl kazanılır | Ne için harcanır | Prestijde |
| --- | --- | --- | --- |
| Normal yumurta | Kümese tıklama (oyuncu ya da otomatik tıklayıcı); çevrimdışı ilerleme (yalnızca otomatik tıklayıcılardan) | Seviye 1 tavuk, Seviye 1 otomatik tıklayıcı ve yemler | Sıfırlanır |
| Altın yumurta | Yalnızca oyuncu seviyesi ödülleri ve başarım ödülleri; tıklamadan düşmez | Kalıcı yükseltmeler | Kalır |
| XP | Kazanılan her yumurta, çevrimdışı kazanç dahil | Harcanmaz; oyuncu seviyesini ve prestij puanını belirler | Kalır |

## 3. Oyun Mekanikleri

Tavuklar ve otomatik tıklayıcılar aynı kurallara uyar: yalnızca Seviye 1 satın alınır, aynı seviyeden 3 birim bir üst seviyeden 1 birime dönüşür ve her seviye bir öncekinin 4 katı güçlüdür.

### 3.1 Tıklama ve tıklama değeri

Tavuklar kendiliğinden yumurtlamaz; kümese her tıklandığında (oyuncu ya da otomatik tıklayıcı) kümesteki bütün tavuklar seviyelerine göre yumurta verir. Bu toplama **tıklama değeri** denir:

- Tıklama değeri: **T = Σ p(Lᵢ) × prestij çarpanı**
- Elle tıklama getirisi: **T × kombo × yem çarpanı**, kritik vuruşta × kritik çarpanı, çift tıklamada × 2
- Otomatik tıklama getirisi: **T × tıklayıcı gücü × yem çarpanı**; kritik ve çift tıklama şansı tıklayıcının kendi değerleriyle hesaplanır, kombo uygulanmaz

Her tıklamada iki şans ayrı ayrı hesaplanır:

- **Kritik vuruş:** tıklamanın verdiği yumurta kritik çarpanıyla çarpılır. Kritik vuruş ekranda altın parıltılı bir yumurta patlamasıyla gösterilir; oyundaki sürpriz anını bu üstlenir.
- **Çift tıklama:** tıklama iki kez sayılır.

Kritik şansı, kritik çarpanı ve çift tıklama şansı altın yumurtayla kalıcı olarak geliştirilir; elle tıklama ve otomatik tıklayıcılar için ayrı yükseltmeler vardır.

Her tur kümeste 1 Seviye 1 tavukla başlar; böylece tıklama hiçbir zaman 0 yumurta vermez.

**T ve prestij:** T prestij çarpanını içerir. Bu yüzden T'yi kullanan her hesap (yem fiyatı, çevrimdışı kazanç, makullük sınırı) prestiji kendiliğinden içerir; prestij çarpanı bu hesaplarda ayrıca çarpılmaz.

**Elle tıklama sınırı:** Saniyede 20'den fazla elle tıklama sayılmaz. Bir insan bu hızı kısa süreler için aşabilir ama sürdüremez; böylece hızlı tıklama yazılımları en fazla bir insan kadar kazanç sağlar. Sunucu makullük hesabında aynı sınırı kullanır (6.2).

### 3.2 Çarpan barı (kombo)

- Ardışık ve hızlı elle tıklamak barı doldurur ve tıklamalara bir çarpan verir; tıklamayı bırakınca bar düşer.
- Bar 0 ile 1 arasında bir doluluk değeri tutar. Her elle tıklama barı sabit bir miktar doldurur, tıklama yokken bar sabit bir hızla boşalır. Çarpan doluluğa doğrusal bağlıdır: **kombo = 1 + doluluk × (üst limit − 1).** Dolma miktarı tıklama başına 0,05, boşalma hızı saniyede 0,2'dir (denge simülasyonuyla seçildi, #142).
- Kombo yalnızca elle tıklamalara uygulanır; otomatik tıklamalarda ve çevrimdışında geçerli değildir.
- Çarpanın üst limiti başlangıçta 2x'tir; her yükseltme +0,1x ekler. Yükseltmenin tavanı 10 kademedir; üst limit en fazla 3x olur.
- Yükseltme altın yumurtayla alınır.

### 3.3 Tavuklar

- Yalnızca Seviye 1 tavuk normal yumurtayla satın alınabilir.
- 10 tavuk seviyesi vardır. Bütün seviyeler tek bir temel tavuk görselinden üretilir ve renk, boyut ve küçük bir aksesuarla (ör. Seviye 4'te fiyonk, Seviye 7'de şapka, Seviye 10'da taç) ayırt edilir. Phaser görseli kodla renklendirdiği için stil tutarlı kalır ve seviyeler telefondaki küçük boyutta da okunur; yeni bir seviye eklemek yalnızca yeni bir renk gerektirir. Otomatik tıklayıcılar için de aynı yöntem kullanılır.
- Seviye L tavuğun tıklama başına üretimi **p(L) = 4^(L−1)**; Seviye 1 tavuk tıklama başına 1 yumurta verir.

| Seviye | Tıklama başına üretim | Gereken Seviye 1 tavuk |
| --- | --- | --- |
| 1 | 1 | 1 |
| 2 | 4 | 3 |
| 3 | 16 | 9 |
| 4 | 64 | 27 |
| 5 | 256 | 81 |
| 6 | 1.024 | 243 |
| 7 | 4.096 | 729 |
| 8 | 16.384 | 2.187 |
| 9 | 65.536 | 6.561 |
| 10 | 262.144 | 19.683 |

Her birleştirme üretimi üçte bir artırır (3 × p → 4 × p) ve kümeste 2 yer boşaltır. 1, 4, 16, 64… dizisi oyuncunun kafasından hesaplayabileceği ve test sırasında hataların kolayca görülebileceği değerler verir.

### 3.4 Kümes ve kapasite

- Kümesin 50 yeri vardır ve bu sayı sabittir; kapasite yükseltmesi yoktur.
- Kümes görsel olarak kare bir çitle çevrilidir. Yer sayısının tam kare olması gerekmez; tavukların çitin içindeki yerleşimi (düzenli sıralar, serbest dağılım ya da dolaşan tavuklar) Görev 4'teki arayüz tasarımında belirlenecek.
- Kümes dolunca tek tavuk satın alınamaz; yer açmak için birleştirme gerekir.
- **Kilitlenme kuralı:** Kapasite, her seviyeden 2 tavuk tutulduğunda dolacak kadar küçük olursa hiçbir birleştirme yapılamaz ve oyun kilitlenir. Bu yüzden kapasite en az 2 × 10 + 1 = 21 olmalıdır; 50 bunun çok üstündedir.
- **Dolu kümeste satın alma:** Bu alt sınır, birleşemeyen en üst seviye kümesin geri kalanını doldurduğunda yetmez: ör. Seviye 1–8'de 2'şer, Seviye 9'da 1 ve Seviye 10'da 33 tavukla kümes 50/50 doludur ve birleştirilecek bir şey yoktur (#529). Bu yüzden kümes doluyken ve birleştirme yapılamıyorken Satın Al düğmesi, birleşip yer açan **en az sayıda** Seviye 1 tavuğu birlikte alır ve hemen birleştirir; otomatik birleştirme olmasa da. Düğme bu sayıyı ve toplam fiyatı gösterir (ör. "Buy ×2"). Fiyat, o kadar tek tek alımın toplamıdır ve her biri alım sayacını (n) artırır; kümes hiçbir an 50'yi aşmaz. Çoğu zaman 1–3 tavuk yeter; en üst seviyenin son yerleri için daha fazlası gerekir, çünkü bir Seviye 10 tavuk 3^9 Seviye 1 tavuktan oluşur. Bu alımda 2 tavuk çıkma şansları uygulanmaz. Otomatik birleştirmeyle Maks düğmesi de aynı kuralla devam eder. Böylece yumurtası olan oyuncu kümesini her zaman en üst seviyeye kadar getirebilir.
- **Neden sabit:** Birleştirme ücretsiz ve her zaman üretimi artırdığı için en iyi durumda kümeste her seviyeden en fazla 2 tavuk, yani yaklaşık 20 tavuk bulunur. Ek kapasite üretimi artırmaz; yalnızca elle oynayan oyuncunun daha büyük partilerle alıp daha seyrek birleştirmesini sağlar ve otomatik birleştirme açılınca bu işlevi de kalmaz. Bir kapasite yükseltmesi bu yüzden altın yumurtayı boşa harcatan bir tuzak olurdu.

### 3.5 Birleştirme (merge)

- Aynı seviyeden 3 tavuk, bir üst seviyeden 1 tavuğa dönüşür.
- Birleştirme ücretsizdir; bedeli, verilen tavuklardır. Yeni tavuk hemen üretmeye başlar.
- Başlangıçta oyuncu birleştirmeyi kendisi yapar. Seviye 2 ve üstündeki her satırın kendi Birleştir düğmesi vardır ve düğme bulunduğu satırın seviyesini üretir (bkz. 1, Ekran düzeni): bir alt seviyeden en az 3 birim olduğunda etkinleşir ve her basış bu 3 birimden o seviyede 1 birim üretir. Hangi seviyenin üretileceğini oyuncu seçer. Toplu birleştirme düğmesi yoktur.
- **Otomatik birleştirme:** Tavuklar ve otomatik tıklayıcılar için iki ayrı kalıcı yükseltmedir (4.1). Açıldığında her satın almadan sonra mümkün olan bütün birleştirmeler, en düşük seviyeden başlayarak zincirleme yapılır. Tavuk otomatik birleştirmesinin fiyatı, ilk prestij civarında alınabilecek şekilde ayarlanır.
- Kalıcı bir yükseltme, birleştirmeden 1 yerine 2 tavuk çıkma şansı verir.

Bir seviyeye ulaşmak için gereken birleştirme sayısı: Seviye 5 için 40, Seviye 6 için 121, Seviye 7 için 364, Seviye 8 için 1.093, Seviye 10 için 9.841. Elle yapıldığında bu sayılar geç turlarda binlerce basışa ulaşır; otomatik birleştirmenin amacı bu yükü kaldırmaktır.

**Tasarım notu:** Birleştirme ücretsiz olduğu ve üretimi artırdığı için her zaman doğru hamledir; bu bir karar değil, yapılması gereken bir iştir. Otomasyonun bir ödül olarak açılması, ilk turun dokunsal ve öğretici kalmasını, geç turların ise idle'a dönmesini sağlar. Oyundaki asıl kararlar şunlardır: tavuk mu tıklayıcı mı alınacağı, altın yumurtanın hangi yükseltmeye harcanacağı, yemde ne kadar risk alınacağı ve prestij zamanı. Karar derinliğinin az olması idle türünde olağan kabul edildi; bu türde oyuncuyu bağlayan şey çoğunlukla sayıların büyümesi, yeni seviyelerin açılması ve tıklamanın hissidir. Prototip testinde oyuncular sıkılırsa ek bir karar mekaniği yeniden ele alınacak (8).

### 3.6 Satın alma ve fiyatlar

- Satın alma, paneldeki Seviye 1 satırında bulunan ×1 ve Maks düğmeleriyle yapılır. Fiyat düğmenin içinde yazar; Maks düğmesi kaç tane alınacağını gösterir. Otomatik satın alma yoktur; böylece oyuncu daha pahalı bir tıklayıcı ya da yem için yumurta biriktirebilir.
- Otomatik birleştirme açıkken Maks, boş yer sayısıyla sınırlanmaz: yumurta yettiği sürece "al, birleştir, tekrar al" döngüsüyle devam eder.
- Tavuk ve otomatik tıklayıcı fiyatları aynı formülü, ayrı tabanlarla kullanır:

**Fiyat = taban × (1 + n)^2,1**

Denge simülasyonu (PBI-03, #142) üssü 2'den 2,1'e, tavuk tabanını 4,35'ten 4,5'e yükseltti; aşağıdaki karşılaştırma tablosu ise eğrinin biçimini seçmek için, eski tabanla yapılan ilk kaba simülasyondan kalmadır.

- n, bu turdaki alım sayısıdır ve prestijde sıfırlanır. Ölen tavuk n'yi düşürmez; "2 tane çıkma" yükseltmelerinden gelen fazladan birimler n'yi artırmaz.
- Bu formülde toplu almanın basit bir kapalı formülü yoktur. Maks düğmesi kaç tane alınabileceğini küçük bir döngüyle ya da ikili aramayla hesaplar; alım sayısı en fazla birkaç on bin olduğu için hesap anında biter.
- Kalıcı "taban fiyatta indirim" yükseltmeleri yalnızca tabanı küçültür.
- Taban kesirli olabildiği için fiyatlar tam sayıya yukarı yuvarlanır.

| Birim | Taban (başlangıç değeri) |
| --- | --- |
| Seviye 1 tavuk | 4,5 yumurta |
| Seviye 1 otomatik tıklayıcı | 45 yumurta (tavuğun 10 katı) |

**Neden bu eğri:** Her yeni seviye bir öncekinin 3 katı alım gerektirdiği için fiyat alım başına üstel artarsa maliyet üstelin de üstünde büyür. Sürüm 2–6'daki taban × 1,005ⁿ eğrisinde Seviye 6 toplam ~4.700 yumurtaya mal oluyordu (prestij ~7 dakikada geliyordu); Seviye 9 ~3 × 10¹⁷, Seviye 10 ~10⁴⁶ yumurtaya mal olduğu için üst seviyelere hiç ulaşılamıyordu. Dört eğri, her birinin tabanı ilk turda Seviye 6'ya 75 dakikada ulaşılacak şekilde ayarlanarak kaba bir simülasyonda karşılaştırıldı. Simülasyon sabit hızda tıklayan ve en akıllıca alımı yapan bir oyuncu varsayar, yükseltmeleri ve kritik vuruşları hesaba katmaz; "geç tur" 3x prestij çarpanı ve otomatik birleştirme demektir; "—" 6 saatte ulaşılamadığını gösterir.

| Eğri | İlk tur: Seviye 6 / 8 / 10 | Geç tur: Seviye 8 / 9 / 10 | Geç turda Seviye 5 tıklayıcı |
| --- | --- | --- | --- |
| taban × 1,005ⁿ (eski) | 7 dk / 14 dk / — | 3 dk / — / — | 5 |
| taban × (1+n) | 75 dk / 2 sa / 3,3 sa | 40 dk / 44 dk / 48 dk | 17 |
| taban × (1+n)^1,5 | 75 dk / 3,7 sa / — | 74 dk / 98 dk / 2,9 sa | 17 |
| taban × (1+n)² | 75 dk / — / — | 2,9 sa / 5,6 sa / 22 sa | 17 |

Üs 2'de Seviye 7–8 prestij sonrası turların hedefi, Seviye 10 ise birkaç prestij gerektiren uzun vadeli bir hedef olur; prestij çarpanı büyüdükçe süreler kısalır. Simülasyon kaba olduğu için bu tablo eğrinin biçimini seçmeye yeter; kesin katsayıları asıl simülasyon belirledi (7.2).

### 3.7 Otomatik tıklayıcılar

Otomatik tıklayıcı belirli aralıklarla kümese kendiliğinden tıklar; oyuncu tıklamasa da yumurta kazandıran tek şey budur. Tavuklar gibi yalnızca Seviye 1'i satın alınır ve 3 tanesi birleşip bir üst seviyeyi oluşturur. Birleştirme düğmesi ve otomatik birleştirme tavuklardaki gibi çalışır; tıklayıcılar için otomatik birleştirme ayrı bir yükseltmedir.

| Seviye | Nasıl elde edilir | Tıklama gücü |
| --- | --- | --- |
| 1 | Normal yumurtayla satın alma | 1x |
| 2 | 3 × Seviye 1 | 4x |
| 3 | 3 × Seviye 2 | 16x |
| 4 | 3 × Seviye 3 | 64x |
| 5 | 3 × Seviye 4 | 256x |

- Otomatik tıklayıcılar kümesten ayrı yuvalarda tutulur. 25 yuva vardır ve bu sayı sabittir; yuva yükseltmesi yoktur. Yuvalar ekranda kümesi çevreleyen bir çemberin üzerinde, kümese bakacak şekilde gösterilir (bkz. 1, Ekran düzeni). Kilitlenmemek için gereken alt sınır 2 × 5 + 1 = 11'dir. Yuvalar dolu ve birleştirme yapılamıyorken (ör. Seviye 1–4'te 2'şer, Seviye 5'te 17 tıklayıcı; #526) kümesteki kural geçerlidir (3.4): Satın Al düğmesi birleşip yer açan en az sayıda Seviye 1 tıklayıcıyı birlikte alır ve birleştirir. Son Seviye 5 yerleri için bu sayı 54'e kadar çıkabilir (bir Seviye 5 tıklayıcı 81 Seviye 1'dir).
- En üst seviye 5 olduğu için Seviye 5 tıklayıcılar birleşemez ve birikir; tur içinde tıklayıcı gücünün tavanı 25 × 256x'tir. İleride Seviye 6 tıklayıcı eklenirse bu tavan kendiliğinden yükselir.
- Tıklama aralığı başlangıçta 10 saniyedir; kalıcı yükseltmeyle kademe başına 0,5 saniye kısalır ve 10 kademede en az 5 saniyeye iner.
- Kendi kritik şansı, kritik çarpanı ve çift tıklama şansı vardır; hepsi altın yumurtayla geliştirilir.
- Çevrimdışı kazanç yalnızca otomatik tıklayıcılardan gelir.

**Tasarım notu:** İlk turda oyuncunun tıklayıcıları büyük olasılıkla Seviye 2–3'te kalır (ör. 20 × 16x / 10 sn ≈ saniyede 32 tıklama) ve elle tıklamayla aynı ölçekte olur. Kaba simülasyonda geç bir turda yaklaşık 17 Seviye 5 tıklayıcıya ulaşıldı (3.6); bu, 10 saniyelik aralıkla saniyede ~435, 5 saniyelik aralıkla ~870 tıklama eder ve oyun idle'a döner. 25 yuvanın tamamı Seviye 5 ve aralık 5 saniyeyken teorik tavan saniyede ~1.280 tıklamadır. Tıklayıcılar her prestijde sıfırlandığı için her tur yine elle tıklamayla başlar; kombo ve elle kritik yükseltmeleri bu yüzden boşa gitmez.

### 3.8 Yemler (süreli güçlendirmeler)

Yemler normal yumurtayla satın alınır ve 60 saniye boyunca güçlendirme verir. Yemlerde bilinçli bir şans (kumar) unsuru vardır. Yemler çekirdek döngüye bağlı değildir ve **düşük önceliklidir**: zaman daralırsa ilk kesilecek özellik budur.

**Fiyat:** Yem fiyatı, oyuncunun yemden göreceği kazançla aynı birimde, saniyelik referans gelir cinsinden belirlenir:

- **R = T × (otomatik tıklama hızı + 5)**
- Otomatik tıklama hızı, tıklayıcıların saniyedeki toplam tıklama gücüdür (Σ güç / aralık).
- 5, varsayılan elle tıklama hızıdır. Gerçek tıklama hızı kullanılmaz; böylece oyuncu tıklamayı bırakıp fiyatı düşüremez.

| Yem | Fiyat | Olası sonuçlar | Ortalama net kazanç |
| --- | --- | --- | --- |
| Mısır (güvenli) | 20 sn R | %100: 60 sn boyunca 2x | +40 sn |
| Solucan (orta) | 80 sn R | %70: 60 sn boyunca 4x · %30: etkisiz | +46 sn |
| Gizemli yem (riskli) | 210 sn R | %50: 60 sn boyunca 10x · %35: etkisiz · %15: rastgele bir tavuk ölür | yaklaşık +48 sn (ölüm riskinin kabaca 12 sn'lik bedeli düşülmüş) |

Fiyatlar, üç yemin ortalama net kazancı birbirine yakın olacak şekilde ayarlandı. Böylece yem seçimi bir hesap sorusu değil, oyuncunun ne kadar risk almak istediğine bağlı bir tercih olur: ortalama kazanç neredeyse aynıdır, değişen yalnızca sonucun ne kadar dalgalandığıdır. Değerler simülasyonun başlangıç noktasıdır.

**Kurallar:**

- Yem çarpanı hem elle hem otomatik tıklamalara uygulanır.
- Aynı anda tek yem etkin olur. Yem bittikten sonra 3 dakikalık bekleme süresi başlar ve bu sürede yeni yem alınamaz; bekleme bitince yem düğmesi hafifçe parlar. Bekleme süresi, yemin her dakika tekrarlanan bir işe dönüşmesini önler. Oyuncu yine süre dolar dolmaz yem alacağı için gerçek bir "ne zaman" kararı doğmaz; idle türünde bekleme süreli güçlendirmeler bu şekilde kabul görür.
- Olasılıklar satın almadan önce oyuncuya açıkça gösterilir.
- Gizemli yemde ölen tavuk rastgele seçilir. Kümesteki son tavuk ölmez.
- Sonuç, satın alma anında kayıtta tutulan bir rastgele sayı tohumuyla (seed) belirlenir ve sonuç gösterilmeden önce kayıt alınır; sayfayı yenilemek sonucu değiştirmez.
- Yemin etkisi çevrimdışında geçerli değildir. Bekleme süresi ise gerçek saatle işler; oyuncu çevrimdışıyken de dolar.
- Yemlere yalnızca normal yumurta harcanır.

**Zaman kalırsa eklenecek yemler:**

- **Kombo yemi (Combo Feed):** 60 saniye boyunca kombo barı düşmez (aktif oyuncu için).
- **Tıklayıcı yemi (Clicker Feed):** 60 saniye boyunca otomatik tıklayıcıların aralığı yarıya iner (idle oyuncu için).

## 4. Kalıcı Yükseltmeler ve Prestij

Kalıcı yükseltmeler altın yumurtayla satın alınır ve prestijden sonra silinmez.

### 4.1 Kalıcı yükseltme listesi

Bütün yükseltmeler aynı fiyat kalıbını kullanır: **k. kademenin fiyatı = taban × 2^(k−1) altın yumurta.** Her yükseltmenin kendi tabanı ve bir en üst kademesi (tavanı) vardır. Tavansız yükseltme yoktur, çünkü altın yumurta geliri oyun boyunca büyür.

| Alan | Yükseltme | Başlangıç → tavan | Taban fiyat (altın yumurta) |
| --- | --- | --- | --- |
| Elle tıklama | Kritik şansı artırma | %5 → %15, kademe başına +%1 (10 kademe) | 2 |
| Elle tıklama | Kritik çarpanı artırma | 3x → 8x, kademe başına +0,5x (10 kademe) | 4 |
| Elle tıklama | Çift tıklama şansı artırma | %2 → %12, kademe başına +%1 (10 kademe) | 4 |
| Elle tıklama | Çarpan barı üst limiti | 2x → 3x, kademe başına +0,1x (10 kademe) | 2 |
| Otomatik tıklayıcı | Tıklama aralığını kısaltma | 10 sn → 5 sn, kademe başına −0,5 sn (10 kademe) | 4 |
| Otomatik tıklayıcı | Kritik şansı artırma | %5 → %15, kademe başına +%1 (10 kademe) | 2 |
| Otomatik tıklayıcı | Kritik çarpanı artırma | 3x → 8x, kademe başına +0,5x (10 kademe) | 4 |
| Otomatik tıklayıcı | Çift tıklama şansı artırma | %2 → %12, kademe başına +%1 (10 kademe) | 4 |
| Satın alma | Tek satın almada 2 tavuk çıkma şansı | %0 → %20, kademe başına +%2 (10 kademe) | 8 |
| Satın alma | Tek satın almada 2 otomatik tıklayıcı çıkma şansı | %0 → %20, kademe başına +%2 (10 kademe) | 8 |
| Satın alma | Tavuk taban fiyatında indirim | taban fiyattan %0 → %20 indirim, kademe başına %2 (10 kademe) | 8 |
| Satın alma | Otomatik tıklayıcı taban fiyatında indirim | taban fiyattan %0 → %20 indirim, kademe başına %2 (10 kademe) | 8 |
| Birleştirme | Tavuk birleştirmede 2 tavuk çıkma şansı | %0 → %10, kademe başına +%1 (10 kademe) | 16 |
| Birleştirme | Otomatik tıklayıcı birleştirmede 2 tane çıkma şansı | %0 → %10, kademe başına +%1 (10 kademe) | 16 |
| Birleştirme | Tavuklar için otomatik birleştirme | Tek kademe (açılır) | 2.000 |
| Birleştirme | Otomatik tıklayıcılar için otomatik birleştirme | Tek kademe (açılır) | 4.000 |
| Çevrimdışı | Çevrimdışı kazanç süre limitini artırma | 4 sa → 12 sa, kademe başına +1 sa (8 kademe) | 8 |

Değerler denge simülasyonundan gelir (PBI-03, #142) ve `packages/shared/src/data/upgrades.ts` dosyasındadır. Bütün yükseltmeleri sonuna kadar almak ~100.000 altın yumurtaya mal olur; bu, başarımlar hesaba katılmadan yaklaşık oyuncu seviyesi 17'ye denk gelir.

Toplam 17 yükseltme vardır. "Altın yumurta düşme şansını artırma" yükseltmesi altın yumurta artık tıklamadan düşmediği için; kümes kapasitesi ve tıklayıcı yuvası yükseltmeleri ise kapasiteler sabitlendiği için (3.4, 3.7) listeden çıkarıldı.

#### Geç oyun dalları (#538)

İlk 17 yükseltmenin toplam 150 kademesi tamamlanınca üç ek dal açılır. Önceki fiyatlar ve etkiler değişmez. Her yeni dal 6 kademelidir; toplam ilerleme 168 kademeye çıkar. Yeni dallar altın yumurta harcar, prestijde korunur ve süre kilidi içermez.

| Kimlik | Etki / kademe | Kademe sayısı | Taban maliyet (altın yumurta) |
| --- | --- | --- | --- |
| lateManualCritMultiplier | Elle tıklama kritik çarpanına +0,5 | 6 | 4.294.967.296 |
| lateClickerCritMultiplier | Otomatik kritik çarpanına +0,5 | 6 | 8.589.934.592 |
| lateComboCap | Kombo tavanına +0,1 | 6 | 17.179.869.184 |

Mevcut k. kademe fiyatı = taban × 2^(k−1) kuralı uygulanır. Böylece tam tavanlar elle/otomatik kritik için ×11 ve kombo için ×3,6 olur. Sayıların tek çalışma kaynağı packages/shared/src/data/upgrades.ts; kilit, satın alma ve etkiler packages/shared/src/upgrades.ts içindedir. Kayıt biçimi değişmez: schemaVersion 1 içindeki upgrades sözlüğüne yeni kimlikler eklenir; eski kayıtlarda bulunmayanlar sıfırdır. Hatalı kilit/kademe kayıtları kabul edilir ve işaretlenir, kilitli faydalar uygulanmaz. Ayrıntılar: [ADR 0007](decisions/0007-late-game-upgrades.md).

### 4.2 Prestij

**Koşul:** Oyuncu bu turda en az bir kez Seviye 6 tavuğa ulaşmış olmalıdır (243 Seviye 1 alım, 121 birleştirme basışı). Seviye 6 tavuk daha sonra bir yem yüzünden ölse bile koşul sağlanmış sayılır. İlk prestij aktif oyunla 60–90 dakikada mümkün olmalıdır; aksi hâlde test eden öğrenciler ve sunumdaki jüri prestiji göremez. Süre fiyat eğrisiyle ayarlandı; simülasyonda ilk prestij ~72 dakikada gelir (7.2). Seviye 7–8 prestij sonrası turların, Seviye 10 ise birkaç prestijden sonraki turların hedefidir (3.6).

**Puan:** Prestij puanı turun yumurtasından değil, tüm zamanların yumurtasından (XP) hesaplanır:

```latex
P_{\text{toplam}} = \left\lfloor 10 \times \sqrt{\text{XP} / E_{\text{min}}} \right\rfloor
```

Prestij yapıldığında oyuncu **P_toplam − (daha önce aldığı puanlar)** kadar yeni puan kazanır. E_min, Seviye 6'ya ilk kez ulaşıldığı andaki tipik toplam yumurtadır; simülasyonla E_min = 6 × 10⁷ seçildi.

**Bonus:** Her puan tıklama değerine kalıcı olarak +%7,5 ekler: **prestij çarpanı = 1 + 0,075 × toplam puan.** Simülasyon (#142) puan başına bonusu %10'dan %7,5'e indirdi; böylece sonraki turlar önceki prestij noktasına önceki sürenin üçte biri ile yarısı arasında ulaşır.

Bu formülün sonuçları:

- İlk prestijde XP ≈ E_min olduğu için oyuncu 10 puan alır ve çarpan 1,75x olur.
- 10 puan daha kazanmak için tüm zamanların yumurtasının 4 katına çıkması gerekir. Kısa turlar neredeyse hiç puan getirmez; bu da prestij spam'ini (dakikalık turlarla sürekli prestij yapmayı) kendiliğinden engeller.
- Ayrı bir sayaç gerekmez; puan zaten tutulan XP'den hesaplanır.

**Arayüz:** Prestij düğmesinde "Şimdi prestij yaparsan +X puan" yazar. X sıfırsa düğme pasiftir.

**Ayar hedefi:** Prestijden sonraki tur, bir önceki prestij noktasına önceki sürenin yaklaşık üçte biri ile yarısı arasında ulaşmalıdır. Puan başına bonus (%7,5) bu hedefe göre artırılıp azaltılır.

### 4.3 Prestijde ne sıfırlanır?

| Öğe | Prestij sonrası |
| --- | --- |
| Normal yumurta | Sıfırlanır |
| Tavuklar | Sıfırlanır; tur 1 Seviye 1 tavukla başlar |
| Otomatik tıklayıcılar | Sıfırlanır |
| Tur içi alım sayaçları (fiyat formülündeki n) | Sıfırlanır |
| Etkin yem | Sona erer |
| Altın yumurta bakiyesi | Kalır |
| Kalıcı yükseltmeler | Kalır |
| Oyuncu seviyesi ve XP | Kalır |
| Prestij puanı | Kalır, her prestijde artar |
| Başarımlar ve tüm zamanlar sayaçları | Kalır |

### 4.4 Kozmetik kümes süslemeleri (#539)

İsteğe bağlı üç statik kümes çerçevesi: Meadow Garland (68.719.476.736 altın yumurta), Twilight Lanterns (274.877.906.944), Royal Coop (1.099.511.627.776). Mevcut 168 oyun yükseltmesi tamamlanınca satın alınabilir; önizleme her zaman açıktır. Her ürün bir kez alınır, yalnızca biri kuşanılır; değiştirme/çıkarma ücretsizdir. Üretim veya istatistik bonusu vermez, oyun ilerlemesi için gerekli değildir. Sahiplik ve seçim prestij/kayıt/hesap değişimlerinde korunur. İlk sürüm yalnızca kümes çerçevelerini içerir; tavuk skinleri ve profil çerçeveleri ertelenmiştir. Katalog ve kayıt stratejisi: [ADR 0008](decisions/0008-golden-egg-cosmetics.md). Kozmetik koleksiyon süresi oyun yükseltme süresinden ayrıdır ve #540 kapsamında ölçülecektir.

## 5. Oyuncu Seviyesi ve Çevrimdışı İlerleme

Oyuncu seviyesi prestijden etkilenmeyen uzun vadeli ilerlemedir ve altın yumurtanın ana kaynağıdır. Çevrimdışı ilerleme ise oyuncu yokken 4 ile 12 saat arası bir süre için kazanç sağlar.

### 5.1 Oyuncu seviyesi

- Her oyuncunun bir seviyesi vardır ve bu seviye prestijden sonra sıfırlanmaz.
- XP, kazanılan toplam yumurta sayısıdır; çevrimdışı kazanç da dahildir.
- Seviye L+1'e geçmek için gereken toplam XP: **1.000 × 3^(L−1).**
- Seviye L'ye ulaşınca verilen ödül: **2^(L−1) altın yumurta.**

| Seviye | Gereken toplam XP | Ödül (altın yumurta) |
| --- | --- | --- |
| 2 | 1.000 | 2 |
| 3 | 3.000 | 4 |
| 4 | 9.000 | 8 |
| 5 | 27.000 | 16 |
| 10 | 6.561.000 | 512 |
| 15 | ~1,6 B | 16.384 |
| 20 | ~387 B | 524.288 |

Ödüller ikiye katlanırken yükseltme fiyatları da kademe başına ikiye katlanır; bu yüzden seviye atladıkça hep bir sonraki kademeye yetecek kadar altın yumurta gelir. Eşikler 3 kat, ödüller 2 kat arttığı için altın yumurta geliri XP'nin yaklaşık 0,63'üncü kuvvetiyle büyür: yumurta 1.000 kat artınca altın yumurta yaklaşık 78 kat artar, yani ekonomi patlamaz. Bütün yükseltmeleri sonuna kadar almak uzun vadeli ama ulaşılabilir bir son hedef olmalıdır. Sürüm 2'deki kaba tahmin yaklaşık Seviye 18'di; iki yükseltme kaldırılıp iki tek kademeli yükseltme eklendiği için simülasyon bu değeri yaklaşık Seviye 17 olarak hesapladı (başarımlar sayılmadan, 4.1). XP çarpanı 3 olarak kaldı.

**Sıralama tablosu:** Tabloda oyuncu seviyesi gösterilir, sıralama toplam XP'ye göre yapılır. Bu, "seviyeye göre sırala, eşitlikte XP'ye bak" kuralıyla aynı sonucu verir ve tek bir sorguyla çalışır. İşaretli hesaplar tabloda görünmez (bkz. 6.2).

### 5.2 Çevrimdışı ilerleme

- Oyuncu yokken kazanç yalnızca otomatik tıklayıcılardan gelir ve çevrimiçi tıklayıcı gelirinin **%100'üdür.** Oyuncu yine de satın almak ve birleştirmek için geri dönmek zorundadır; süre limiti de ek bir dönüş sebebidir.
- Çevrimdışında kümes ve tıklayıcılar değişmediği için hesap tek bir formüldür: **kazanç = T × (Σ tıklayıcı gücü / aralık) × kritik ve çift tıklamanın beklenen değeri × süre.** T prestij çarpanını zaten içerdiği için (3.1) prestij ayrıca çarpılmaz. Kritik ve çift tıklama rastgele değil beklenen değerle uygulanır; örneğin %10 kritik şansı ve 5x kritik çarpanı ortalama 1,4x eder. Kombo ve yem uygulanmaz.
- Kazanılan yumurta XP sayılır; seviye ödülleri çevrimdışında da kazanılır.
- Hesaplamayı sunucu yapar. Süre, son kaydın sunucudaki zaman damgasıyla ölçülür; cihaz saatini ileri almak işe yaramaz.
- Süre limiti başlangıçta 4 saattir. Altın yumurtayla 1'er saatlik 8 kademede 12 saate çıkar; kademe fiyatı taban × 2^(k−1). 4 saat bir okul ya da iş bloğunu, 8 saat bir geceyi, 12 saat gece ile sabahı kapsar.
- **Arka plan:** Tarayıcılar arka plandaki sekmelerin zamanlayıcılarını yavaşlatır, telefonda uygulama arka plana geçince tamamen durur. Bu yüzden oyun gizlendiği anda (`visibilitychange`) kayıt alır ve geri dönüldüğünde aradaki süreyi çevrimdışı olarak hesaplar.
- **Dönüş ekranı:** Oyuncu döndüğünde "Sen yokken X yumurta kazandın" özeti gösterilir.

## 6. Hesaplar, Sunucu ve Sosyal Özellikler

Kayıt bulutta tutulur; böylece oyuna bilgisayarda ve telefonda kaldığı yerden devam edilir. Sunucu aynı zamanda hileye karşı son kontrol noktasıdır.

### 6.1 Hesaplar ve giriş

- Oyun tarayıcıda çalışır; telefonda ana ekrana eklenebilen bir web uygulaması (PWA) olarak oynanır. Uygulama mağazasında yayınlanmaz.
- Her kullanıcının benzersiz bir ID'si ve benzersiz bir kullanıcı adı olur.
- İlk sürümdeki giriş yöntemleri: e-posta ya da kullanıcı adı + parola, Google ile giriş ve misafir hesap.
- Kayıt dosyası bulutta saklanır ve hesaba bağlıdır.

**Parola:** Kullanıcı adıyla giriş yapılabilse de parolalı hesaplarda e-posta zorunludur. Parolalar sunucuda yalnızca hash'lenmiş olarak (ör. bcrypt) saklanır. Parola sıfırlama e-postayla yapılır; ücretsiz katmanı olan bir e-posta servisi (ör. Resend ya da Brevo) kullanılır. Kayıt sırasında ayrıca e-posta doğrulaması yapılmaz; adresin oyuncuya ait olduğunu sıfırlama bağlantısının kendisi kanıtlar.

**Kullanıcı adı kuralları:**

- 3–16 karakter; yalnızca İngilizce harfler (a–z), rakamlar ve alt çizgi.
- Benzersizlik büyük/küçük harfe duyarsız kontrol edilir ("Ozan" ile "ozan" aynı ad sayılır). Türkçe harflere izin verilmemesinin sebebi, JavaScript'te "I" harfinin küçüğünün dil ayarına göre "i" ya da "ı" olabilmesi; bu, aynı adın cihaza göre farklı sayılmasına yol açardı.
- Basit bir küfür listesiyle filtrelenir.

**Misafir ilerlemesinin kaydedilmesi:**

1. Misafir girişinde de sunucu gerçek bir kullanıcı kaydı (ID) oluşturur ve cihazda bir oturum anahtarı saklar; ilerleme ilk andan itibaren buluta kaydedilir.
2. Oyuncu "Hesabı kaydet" dediğinde aynı ID'ye e-posta + parola ya da Google bağlanır ve bir kullanıcı adı seçilir. Veri taşınmaz, yalnızca hesabın türü değişir.
3. Bağlanmak istenen e-posta ya da Google hesabının zaten bir oyunu varsa iki kaydın seviyesi yan yana gösterilir ve oyuncu hangisini tutacağını seçer.
4. Misafire, tarayıcı verisi silinirse ya da cihaz değişirse ilerlemesini kaybedeceği uygun anlarda hatırlatılır (ör. ilk prestijde).
5. Misafir hesaplar sıralama tablosunda görünmez ve arkadaş ekleyemez; bu da hesap kaydetmeye bir sebep olur.
6. 90 gün boyunca giriş yapılmayan misafir hesaplar silinir. Bu kural 4. adımdaki hatırlatmalarda oyuncuya söylenir.

### 6.2 Hile önleme ve iki cihaz sorunu

Aşağıdaki önlemler birlikte uygulanır:

1. **Tek etkin oturum:** Oyun açıldığında sunucu yeni bir oturum anahtarı verir ve eskisini geçersiz kılar. Eski cihazın bir sonraki kaydı reddedilir ve ekranda "Oyun başka bir cihazda açıldı – burada devam et" uyarısı çıkar. "Devam et" oturumu geri alır ve buluttaki son kaydı yükler.
2. **Sürümlü kayıt:** Her kaydın bir sürüm numarası olur; sunucu yalnızca son bilinen sürümün üzerine gelen kaydı kabul eder. Eski bir kayıt yenisinin üstüne yazılamaz. Bu bir veri bütünlüğü kuralıdır ve aşağıdaki işaretleme politikasından bağımsız olarak reddeder.
3. **Makullük kontrolü:** Sunucu iki kayıt arasındaki yumurta artışını, geçen süre ve kayıtlı tavuk ve tıklayıcı durumuyla ulaşılabilecek en yüksek kazançla karşılaştırır. Üst sınır T üzerinden hesaplanır (T prestiji zaten içerir, bu yüzden prestij ayrıca çarpılmaz; 3.1) ve elle tıklama sınırını (saniyede 20), en yüksek komboyu, kritik ve çift tıklamayı ve 10x yemi hesaba katar. Sınır cömert tutulur (ör. hesaplanan en yüksek kazancın 2 katı); böylece yalnızca bariz hileler yakalanır.
4. **Altın yumurta ve prestij puanı kontrolü:** İstemci altın yumurta bakiyesini ve prestij puanını kayıtla birlikte gönderir. Sunucu bunları kontrol eder: bakiye en fazla (seviye ödülleri + başarım ödülleri − yükseltmelere harcanan) olabilir; prestij puanı da XP'den hesaplanan değeri aşamaz.

**Sınırı aşan ya da tutarsız kayıtlar:** Kayıt reddedilmez, kabul edilir. Hesap işaretlenir; küresel sıralama tablosundan ve arkadaş sıralamasından çıkarılır. Oyuncuya suçlamayan bir dille bildirim gösterilir ve bir iletişim yolu sunulur, örneğin: "Hesabında olağan dışı bir ilerleme tespit edildi, bu yüzden sıralamada gösterilmiyor. Bir hata olduğunu düşünüyorsan bize yaz." Her işaretleme günlüğe yazılır; ekip bu kayıtları inceleyerek ya hileyi doğrular ya da formüldeki hatayı bulur. Gerekçe: oyun tek oyunculu olduğu için hile yalnızca sıralamada başkalarını etkiler; formüldeki bir hata yüzünden dürüst bir oyuncunun ilerlemesini silmek hileden daha kötü bir deneyimdir.

**Kayıt sıklığı:** Kayıt 15 saniyede bir ve sekme kapanırken ya da uygulama arka plana geçerken yapılır; böylece cihaz değiştiren oyuncu en fazla birkaç saniyelik ilerleme kaybeder.

**Kayıt içeriği:** Kayıt belgesinin alanları ve sunucunun uç noktalarının ilk taslağı 7.3'te; Görev 1'de kesinleşecek.

### 6.3 Sıralama tablosu ve başarımlar

- Küresel sıralama tablosunda oyuncu seviyesi gösterilir; sıralama toplam XP'ye göre yapılır. Misafir ve işaretli hesaplar görünmez.
- 24 başarım vardır. Her başarım zorluğuna göre küçük bir altın yumurta ödülü verir: kolay 2, orta 10, zor 50. Listenin tamamı 440 altın yumurta eder; kaba tahminle ilk prestije kadar seviye ödüllerinin yaklaşık %10'u kadardır, sonrasında önemsizleşir. Liste sınırlı olduğu için ekonomiyi bozmaz.

| Kategori | Ad | Oyundaki adı | Koşul | Zorluk |
| --- | --- | --- | --- | --- |
| İlerleme | İlk Adım | First Cluck | İlk birleştirmeni yap | Kolay |
| İlerleme | Serpilen Piliç | Spring Chicken | Seviye 4 tavuğa ulaş | Kolay |
| İlerleme | Kümesin Gururu | Pride of the Coop | Seviye 6 tavuğa ulaş | Orta |
| İlerleme | Altın Tüy | Golden Feather | Seviye 8 tavuğa ulaş | Zor |
| İlerleme | Tavukların Tavuğu | Queen of the Coop | Seviye 10 tavuğa ulaş | Zor |
| İlerleme | Ev Dolu | Full House | Kümesi ilk kez tamamen doldur | Kolay |
| Birleştirme | Üçü Bir Arada | Three of a Kind | Toplam 100 birleştirme yap | Kolay |
| Birleştirme | Birleştirme Ustası | Merge Master | Toplam 1.000 birleştirme yap | Orta |
| Tıklama | Parmak Isınması | Finger Warm-Up | 1.000 kez elle tıkla | Kolay |
| Tıklama | Tık Tık, Kim O? | Knock Knock | 100.000 kez elle tıkla | Zor |
| Tıklama | Tam Gaz | Full Throttle | Kombo barını tavanına kadar doldur | Orta |
| Tıklama | Çifte Şans | Double Yolk | Aynı tıklamada hem kritik hem çift tıklama yap | Kolay |
| Tıklayıcı | Yardımcı Eller | Helping Hands | İlk otomatik tıklayıcını al | Kolay |
| Tıklayıcı | Tıklayan Makine | Clicking Machine | Seviye 5 tıklayıcıya ulaş | Zor |
| Prestij | Yeniden Doğuş | Hatched Again | İlk prestijini yap | Orta |
| Prestij | Tekrar Tekrar | Again and Again | 5 kez prestij yap | Zor |
| Prestij | Sonsuz Kümes | Endless Coop | 10 kez prestij yap | Zor |
| Yem | Büyük İkramiye | Jackpot | Gizemli yemden 10x kazan | Orta |
| Yem | Acı Kayıp | Fowl Luck | Gizemli yemde bir tavuk kaybet | Kolay |
| Oyuncu seviyesi | Deneyimli Çiftçi | Seasoned Farmer | Oyuncu seviyesi 10'a ulaş | Orta |
| Oyuncu seviyesi | Çiftlik Efsanesi | Farm Legend | Oyuncu seviyesi 20'ye ulaş | Zor |
| Çevrimdışı | Uykucu | Sleepyhead | Çevrimdışı süre limitinin tamamını doldurup dön | Orta |
| Sosyal | Artık Resmi | It's Official | Misafir hesabını kaydet | Kolay |
| Sosyal | Kümes Komşusu | Good Neighbor | İlk arkadaşını ekle | Kolay |

**Uygulama notları:**

- Başarımlar kodda değil, bir veri dosyasında tanımlanır (kimlik, ad, koşul, zorluk); liste kod değişmeden genişletilebilir.
- Kayıtta tüm zamanlar sayaçları tutulur: toplam elle tıklama, toplam birleştirme, prestij sayısı ve ulaşılan en yüksek tavuk seviyesi. Son ikisi arkadaş profilinde de kullanılır.
- "Acı Kayıp" bilinçli olarak eklendi: kumarın kötü sonucu küçük bir ödüle dönüşür ve kayıp daha kolay sindirilir.
- Sunucu, kayıttaki değerlere bağlı başarımları (oyuncu seviyesi, prestij sayısı, en yüksek tavuk seviyesi gibi) kendisi doğrular. Tek bir anlık olaya bağlı başarımlarda (ör. Çifte Şans, Büyük İkramiye) istemcinin bildirimine güvenilir; bunun en kötü etkisi 440 altın yumurtadır.
- Otomatik birleştirmeler de birleştirme sayacına dahildir.
- "Ev Dolu" bilinçli bir meydan okumadır. Birleştirme her zaman kârlı olduğu için normal oyunda kümeste yaklaşık 20 tavuk bulunur; bu başarım yalnızca bilerek birleştirmeyen oyuncuya açılır.

### 6.4 Arkadaşlar

- **Ekleme:** Benzersiz kullanıcı adıyla istek gönderilir, karşı taraf onaylar. Gelen istek reddedilebilir; arkadaşlıktan çıkarılabilir.
- **Sınır:** Bir oyuncunun en fazla 100 arkadaşı olabilir.
- **Profilde görünenler:** kullanıcı adı, oyuncu seviyesi, prestij sayısı, ulaşılan en yüksek tavuk seviyesi ve başarım sayısı.
- **Arkadaş sıralaması:** Küresel tabloyla aynı ölçüt, yalnızca arkadaşlar arasında. İşaretli hesaplar burada da görünmez.
- **Kapsam dışı:** Mesajlaşma yoktur. Mesajlaşma moderasyon, şikâyet sistemi ve küçük yaştaki oyuncuların güvenliği gibi büyük bir iş yükü getirir.
- **Sonraki sürüm için:** Arkadaşın kümesini salt okunur görmek.
- **Öncelik:** Arkadaşlar, zaman daralırsa kesilecekler listesindedir (8). Küresel sıralama tablosu her durumda kalır.

### 6.5 Kişisel veri ve hesap silme

- Toplanan veri en aza indirilir: kullanıcı adı, e-posta (yalnızca parolalı hesaplarda), Google hesap kimliği (Google ile girişte) ve oyun verisi. Gerçek ad ve doğum tarihi sorulmaz.
- Bir **gizlilik politikası** ve **KVKK aydınlatma metni** yazılır: hangi verinin neden toplandığı, nerede saklandığı ve nasıl silinebileceği kısa ve anlaşılır bir dille anlatılır. Metinlere menüden ve hesap oluşturma ekranından ulaşılır. Hukuki gereklilikler için ders danışmanının ya da üniversitenin hukuk biriminin görüşü alınmalıdır.
- **Hesap silme:** Ayarlar menüsünde "Hesabı sil" seçeneği vardır. Oyuncu onay verince hesap, kayıtlar, arkadaşlıklar ve sıralama kaydı hemen silinir; işaretleme günlüklerindeki kayıtlar kimliksizleştirilir.

## 7. Teknoloji ve Denge Simülasyonu

Yığın TypeScript ile tarayıcı oyunu, Node.js sunucusu ve PostgreSQL veritabanıdır.

| Katman | Planlanan seçim |
| --- | --- |
| İstemci | TypeScript + bir oyun kütüphanesi (ör. Phaser) kümes ve tıklayıcı halkası için; üst çubuk, panel ve pencereler HTML/CSS. Tarayıcıda ve telefonda PWA olarak oynanır |
| Sunucu | Node.js (TypeScript) |
| Veritabanı | PostgreSQL |
| Barındırma | Render: oyun statik site, API Docker web servisi (Frankfurt); veritabanı Neon PostgreSQL (Frankfurt); hepsi ücretsiz planda, API boşta uyuyabilir ([ADR 0002](decisions/0002-hosting.md)). Alan adı yayına bırakıldı (PBI-51) |
| Ses | Efektler ve müzik; yalnızca açıkça serbest lisanslı (ör. CC0) kaynaklar, kaynak ve lisans listesiyle |

**Ortak formül modülü:** Sunucu, çevrimdışı kazancı, makullük sınırını, altın yumurta bakiyesini ve prestij puanını oyunun formülleriyle birebir aynı şekilde hesaplamak zorunda. Bu yüzden bütün oyun formülleri (üretim, fiyat, XP, prestij, çevrimdışı) TypeScript ile tek bir ortak modülde bir kez yazılır; istemci, sunucu ve denge simülasyonu aynı modülü kullanır. Node.js seçiminin ana gerekçesi budur.

### 7.1 Büyük sayılar

Yumurta miktarları milyarların, geç oyunda trilyonların ötesine çıkacak. Gösterim için "Oyun içi metinler" bölümündeki kısaltmalar kullanılır (1.2K, 3.4M, 5.6B, 7.8T, ardından Qa, Qi…).

- JavaScript'in `number` tipi (64 bit kayan nokta, ~1,8 × 10³⁰⁸'e kadar) bu oyunun ölçeği için yeterlidir; ayrı bir büyük sayı kütüphanesine gerek yoktur.
- PostgreSQL'de `bigint` en fazla ~9,2 × 10¹⁸ tutar ve uzun oyunda taşabilir. Yumurta ve XP için `double precision` ya da `numeric` kullanılmalıdır.

### 7.2 Denge simülasyonu

Küçük bir program oyun ekonomisini simüle eder; amaç oyunun ne çok hızlı ne çok yavaş ilerlemesidir. Simülasyon yalnızca katsayıları ayarlamakla kalmaz, formüllerin biçiminin hedefleri karşılayıp karşılamadığını da sınar: Sürüm 6'ya kadar kullanılan üstel fiyat eğrisi hiçbir katsayıyla hedefleri karşılayamadığı için biçim olarak değiştirildi (3.6).

**Uyarı:** Bu dokümandaki süreler ve sayısal tahminler (ilk prestij süresi, tıklayıcı sayıları, yem kazançları, başarım ödüllerinin payı gibi) kaba hesaplardan gelir. Doğrulanmış gerçekler olarak değil, simülasyon ve prototip testiyle sınanacak hipotezler olarak okunmalıdır.

| Parametre | Başlangıç değeri | Bölüm |
| --- | --- | --- |
| Tavuk fiyatı tabanı | 4,5 yumurta | 3.6 |
| Tıklayıcı fiyatı tabanı | 45 yumurta | 3.6 |
| Fiyat eğrisinin üssü | 2,1 | 3.6 |
| Elle tıklama sınırı | saniyede 20 | 3.1 |
| Kritik ve çift tıklama başlangıç şansları, kritik çarpanı | Kritik %5 × 3, çift tıklama %2 (elle ve otomatik tıklayıcı için aynı) | 3.1 |
| Kombo dolma ve düşme hızı, kombo tavanı | Tıklama başına +0,05, saniyede −0,2; 2x başlangıç, 3x tavan (10 kademe) | 3.2 |
| Yem fiyatları, olasılıkları ve bekleme süresi | 3.8'deki tablo; 3 dk | 3.8 |
| Kalıcı yükseltme tabanları ve tavanları | 4.1'deki tablo | 4.1 |
| Otomatik birleştirme yükseltmelerinin fiyatı | Tavuk 2.000, tıklayıcı 4.000 altın yumurta (tavuk otomatik birleştirmesi ilk turun ~47. dakikasında alınır) | 3.5, 4.1 |
| E_min | 6 × 10⁷ yumurta | 4.2 |
| Prestij puanı başına bonus | %7,5 | 4.2 |
| XP eşik çarpanı | 3 | 5.1 |

Değerler PBI-03 denge simülasyonuyla (#142) seçildi ve `packages/shared/src/data/` altındaki dosyalarda tutulur; test çalıştırması: `docs/tests/runs/2026-11-14-PBI-03.md`. Simüle edilen oyuncu saniyede 5 kez tıklar, birleştirme düğmesine saniyede 1 kez basar, altın yumurtayı sabit bir öncelik listesine harcar ve prestijle puanını en az ikiye katlayabileceği ilk anda prestij yapar. Bu oyuncuyla ilk prestij ~72 dakikada gelir ve sonraki turlar önceki prestij noktasına önceki sürenin 0,36–0,46'sı kadar sürede ulaşır (tek tohum; diğer tohumlarda 0,26–0,62).

**Hedefler:**

- İlk 10 dakikada sık birleştirme ve birkaç yeni tavuk seviyesi (ör. Seviye 3–4).
- İlk prestij aktif oyunla 60–90 dakikada.
- Prestijden sonraki tur, bir önceki prestij noktasına önceki sürenin üçte biri ile yarısı arasında ulaşsın.
- Seviye 7–8 prestij sonrası turlarda, Seviye 10 birkaç prestijden sonra ulaşılabilir olsun.
- Bütün yükseltmelerin sonuna kadar alınması uzun vadeli bir hedef olarak kalsın (başarımlar sayılmadan yaklaşık oyuncu seviyesi 17, 4.1).
- Kümes ve tıklayıcı yuvaları hiçbir durumda kilitlenmesin (3.4, 3.7): dolu ve birleştirilemez durumda yumurtası olan oyuncu her zaman birleşip yer açan bir alım yapabilmeli. Simülasyonun kilitlenme kontrolü ikisine de bakar.

**Modellenmesi gerekenler:**

- Otomatik birleştirme açılmadan önce asıl sınırlayıcı yumurta değil, oyuncunun düğmeye basma hızıdır. Her birleştirme basışı tek bir üçlüyü birleştirdiği için simülasyon bu dönemde saniyedeki basış sayısını sınırlamalı; otomatik birleştirme açıldıktan sonra bu sınır kalkar.
- Elle tıklama hızı varsayımı (ör. saniyede 5) ile otomatik tıklayıcıların katkısı ayrı ayrı izlenmelidir.
- Fiyat eğrisinin üssü ve tabanı sonucu güçlü biçimde etkiler (3.6). Simülasyon bunları küçük adımlarla taramalıdır.

Geç oyun ölçümü (#538): aynı referans oyuncu ve 1–3 tohumlarında ilk 150 kademe 2,70–2,75 saatte, genişletilmiş 168 kademe 15,17–15,29 saatte tamamlanır. İlk prestij 71,5–72,3 dakika olarak kalır. Bu ölçüm yalnızca ideal/aktif simülasyon içindir; gündelik oyuncu hedefi, kozmetik harcama politikası ve nihai TARGETS onayı #540 kapsamında açıktır. Rapor: [538 simülasyonu](tests/runs/2026-12-13-538-simulation.json).

### 7.3 İstemci–sunucu sözleşmesi (ilk taslak)

Görev 2 (istemci) ve Görev 3 (sunucu) paralel yürüdüğü için iki grubun, kayıt belgesinin alanları ve sunucunun uç noktaları üzerinde baştan anlaşması gerekir. Aksi hâlde iki grup birbirine uymayan iki parça teslim eder. Aşağıdaki taslak Görev 1'de kesinleşir; sonradan yapılacak değişiklikler iki grubun onayıyla yapılır.

**Kayıt belgesinin alanları:**

| Grup | Alanlar |
| --- | --- |
| Kayıt bilgisi | Sürüm numarası, son kayıt zamanı (sunucu yazar) |
| Tur durumu | Normal yumurta; her seviyedeki tavuk sayısı; her seviyedeki tıklayıcı sayısı; tavuk ve tıklayıcı alım sayaçları (n); bu turda ulaşılan en yüksek tavuk ve tıklayıcı seviyesi |
| Yem | Etkin yem ve bitiş zamanı, bekleme süresinin bitiş zamanı, rastgele sayı tohumu |
| Kalıcı ilerleme | XP, altın yumurta bakiyesi, kalıcı yükseltme kademeleri, alınmış prestij puanı, prestij sayısı |
| Tüm zamanlar sayaçları | Toplam elle tıklama, toplam birleştirme, ulaşılan en yüksek tavuk seviyesi |
| Başarımlar ve ipuçları | Açılmış başarımlar, gösterilmiş ipuçları |
| Ayarlar | Ses efektleri, müzik, ipuçları açık/kapalı |

**Sunucunun uç noktaları:**

| Alan | Uç noktalar |
| --- | --- |
| Hesap | Misafir oluşturma; e-posta ya da kullanıcı adıyla kayıt ve giriş; Google ile giriş; misafiri kalıcı hesaba bağlama; çıkış; parola sıfırlama isteği ve onayı; hesap silme |
| Kayıt | Son kaydı yükleme (çevrimdışı kazanç ve dönüş özetiyle birlikte); sürümlü kayıt gönderme (prestij de bir kayıt olarak gönderilir) |
| Sıralama | Küresel sıralama; arkadaş sıralaması |
| Arkadaşlar | Arkadaş listesi; istek gönderme, kabul ve ret; arkadaşlıktan çıkarma; profil görüntüleme |

Oturum anahtarı her istekte gönderilir. Tek etkin oturum ve sürüm kontrolü (6.2) kayıt gönderme uç noktasında uygulanır; makullük, altın yumurta ve prestij puanı kontrolleri de burada yapılır.

## 8. Proje Planı

Proje 6 kişilik bir ekiple, 5 görevde yaklaşık 12 haftada tamamlanacak. Görev 2 ve 3 paralel yürür (ör. 3 kişi istemci, 3 kişi sunucu); iki grubun ortak noktası Görev 1'de yazılacak ortak formül modülüdür. Bu durumda en uzun yol 2 + 4 + 2 + 2 = 10 haftadır ve dönem sonu için yaklaşık 2 haftalık tampon kalır.

| # | Görev | Süre | Kapsam | Ana risk |
| --- | --- | --- | --- | --- |
| 1 | Fikri netleştirme, planlama, simülasyon ve prototip | \~2 hafta | Ortak formül modülü ve birim testleri; formüllerin simülasyonla ayarlanması (7.2); API sözleşmesi ve kayıt şemasının kesinleşmesi (7.3); barındırma servisinin seçimi; alan adının alınması; repo düzeni ve dal kullanım kuralları; görev dağılımı. **Görevin sonunda:** tıklama, Seviye 1 satın alma, satır başına birleştirme ve prestijden oluşan sade, oynanabilir bir prototip (sunucusuz, grafiksiz) 3–5 kişiye 20'şer dakika oynatılır; ekip yalnızca izler ve not alır (nerede sıkılıyorlar, nerede takılıyorlar, ilk prestij kaç dakika sürüyor). | Simülasyonun, prototipin ya da API sözleşmesinin geç bitmesi Görev 2 ve 3'ü bekletir; 2 kişi prototipe, diğerleri simülasyon, sözleşme ve planlamaya ayrılabilir. |
| 2 | Oyun mekaniği | \~3 hafta | Tıklama, kombo, kritik ve çift tıklama, elle tıklama sınırı, tavuklar ve tıklayıcılar, ×1 / Maks satın alma, elle ve otomatik birleştirme, kalıcı yükseltmeler, oyuncu seviyesi, XP ve seviye ödülleri, prestijin mantığı, büyük sayıların gösterimi; yemler (düşük öncelik) | Ekipteki ön bilgi düzeyleri farklı; fiyat ve formüllerin dengelenmesi gerekiyor. |
| 3 | Sunucu, hesaplar ve sosyal özellikler | \~4 hafta | **İlk hafta:** sunucu ve veritabanının HTTPS ile gerçek bir adreste çalışır hâle getirilmesi; alan adı yayına ertelendi (PBI-51), o zamana kadar adres `chicknclick.onrender.com` (PWA, Google girişi ve güvenli çerezler HTTPS gerektirir). Ardından: giriş sistemi (Google OAuth yapılandırması dahil) ve e-postayla parola sıfırlama, misafir akışı, bulut kayıt, çevrimdışı hesap, makullük kontrolü ve işaretleme, altın yumurta ve prestij doğrulaması, sıralama tablosu, arkadaşlar (kesilebilir), gizlilik metinleri ve hesap silme | Hile kontrolünün dürüst oyuncuları yanlışlıkla işaretlemesi; aynı anda iki cihazda oynama. |
| 4 | Arayüz, grafikler, prestij ve başarımlar | \~2 hafta | Yan ve alt panel düzenleri, üst bilgi çubuğu, kare çitli kümes ve tavukların yerleşimi, kümesi çevreleyen tıklayıcı halkası, tek temel görselden renk, boyut ve aksesuarla seviye görselleri, satın alma ve birleştirme düğmeleri, kritik vuruş animasyonu, bağlamsal ipuçları, ses efektleri ve müzik, ayarlar menüsü, PWA (manifest, service worker), prestij ekranı, dönüş özeti, başarımlar | Ekipte grafik tasarımcı yok; ücretsiz görsel, ses ve müziklerin lisanslarına dikkat edilmeli (kaynak ve lisans listesi tutulur); her seviye kümeste ayırt edilebilmeli. |
| 5 | Test, yayın ve sunum | \~2 hafta | Test, başka öğrencilere oynatma, 50 tavuğun telefonda ayırt edilebilirliği, işaretleme günlüklerinin incelenmesi, hata düzeltme, yayına alma, final sunumu | Hatalar geç fark edilir; dönem sonunda zaman daralır. |

**Zaman daralırsa kesilecekler (sırasıyla):** Kombo yemi ve Tıklayıcı yemi → bütün yem mekaniği → arkadaşlar (küresel sıralama tablosu kalır) → başarımların bir kısmı. Arkadaşın kümesini görme zaten sonraki sürüme bırakıldı.

## 9. Kararlar ve Açık Sorular

### Kararlaştırılanlar

- [x] Tıklama değeri kümesteki tavukların toplam üretimidir; her tur 1 tavukla başlar; yem çarpanı elle ve otomatik tıklamalara uygulanır (3.1).
- [x] Birleştirme oranı 3; birleştirme ücretsizdir; Birleştir düğmesi ürettiği seviyenin satırında (Seviye 2 ve üstü) ve her basış bir alt seviyeden 3 birimi o seviyede 1 birime çevirir; toplu birleştirme düğmesi yok (1, 3.5).
- [x] Tavuklar ve tıklayıcılar için ayrı ayrı açılan iki otomatik birleştirme yükseltmesi (3.5, 4.1).
- [x] Satın alma Seviye 1 satırındaki ×1 ve Maks ile, fiyat düğmenin içinde; otomatik satın alma yok (1, 3.6).
- [x] Tavuk üretimi p(L) = 4^(L−1), 10 seviye (3.3).
- [x] Kümes 50 yerde sabit, kare bir çitle çevrili; kapasite yükseltmesi yok (3.4).
- [x] Otomatik tıklayıcı: 3'lü birleştirme, güç 4^(L−1), 5 seviye, 25 sabit yuva, aralık 10 → 5 sn (3.7).
- [x] Fiyat eğrisi: taban × (1 + n)^2,1 (tavuk 4,5, tıklayıcı 45), n bu turdaki alım sayısı; tıklayıcı tabanı tavuğun 10 katı (3.6).
- [x] Altın yumurta yalnızca seviye ve başarım ödülüdür; yükseltme fiyatları taban × 2^(k−1); her yükseltmenin tavanı vardır (2, 4.1).
- [x] Yemler: 3 risk yemi (20 / 80 / 210 sn R, ortalama kazançları eşitlenmiş), her yemden sonra 3 dakika bekleme, rastgele tavuk ölümü, son tavuk ölmez, düşük öncelik (3.8).
- [x] Prestij: bu turda Seviye 6, puan tüm zamanların XP'sinden, puan başına +%7,5 (4.2).
- [x] Oyuncu seviyesi: eşik 1.000 × 3^(L−1), ödül 2^(L−1) altın yumurta (5.1).
- [x] Çevrimdışı: %100 verim, 4 → 12 saat, 1'er saatlik 8 kademe (5.2).
- [x] Misafir hesap akışı, e-postayla parola sıfırlama, 90 günlük misafir temizliği, kullanıcı adı kuralları (a–z, 0–9, _), PWA (6.1).
- [x] İki cihaz ve hile: tek oturum, sürümlü kayıt, makullük kontrolü; istemci gönderir, sunucu kontrol eder; aşan kayıt işaretlenir ve oyuncuya bildirilir (6.2).
- [x] Arkadaşlar: profil bilgileri, arkadaş sıralaması, çıkarma ve reddetme, 100 sınırı, mesajlaşma yok; zaman daralırsa kesilebilir (6.4).
- [x] Başarımlar: 24 başarım, 2 / 10 / 50 altın yumurta ödül; doğrulanamayanlarda istemcinin bildirimine güvenilir; otomatik birleştirmeler sayaca dahil (6.3).
- [x] Ekip 6 kişi; sunucu Node.js; bütün formüller ortak bir TypeScript modülünde (7, 8).
- [x] Ekran düzeni: yatay ekranda yan panel, dikey ekranda alt panel; üst bilgi çubuğu; Tavuk / Tıklayıcı / Yükseltmeler sekmeleri; Tavuk ve Tıklayıcı sekmelerinde seviye başına bir satır, yalnızca ulaşılmış seviyeler ve bir kilitli seviye görünür; tıklayıcılar kümesi çevreleyen bir halkada (1).
- [x] Oyunun dili İngilizce; sayılar K / M / B / T, ardından Qa, Qi… (1).
- [x] İlk açılışta giriş ekranı yok; oyun bağlamsal ipuçlarıyla öğretilir (1).
- [x] T prestij çarpanını içerir; çevrimdışı formülünde prestij ayrıca çarpılmaz (3.1, 5.2).
- [x] Elle tıklama sınırı saniyede 20 (3.1).
- [x] Seviye görselleri tek temel görselden renk, boyut ve aksesuarla (3.3).
- [x] Ses efektleri ve müzik, ayrı açma/kapama; ayarlar menüsünün içeriği (1, 7).
- [x] Gizlilik politikası, KVKK aydınlatma metni ve onaydan hemen sonra hesap silme (6.5).
- [x] Prototip ve erken oyuncu testi Görev 1'in sonunda; seviye, XP ve prestij mantığı Görev 2'de; yayın altyapısı Görev 3'ün ilk haftasında; Görev 3 4 hafta; alan adı alınacak (8).
- [x] Karar derinliğinin az olması kabul edildi; prototip testinde yeniden değerlendirilecek (3.5).
- [x] API sözleşmesi ve kayıt şeması Görev 1'in çıktısı; ilk taslak 7.3'te (7.3, 8).
- [x] Kombo çarpanı bar doluluğuyla doğrusal; fiyatlar yukarı yuvarlanır; yem bekleme süresi gerçek saatle işler; "Ev Dolu" bilinçli bir meydan okuma (3.2, 3.6, 3.8, 6.3).
- [x] Barındırma: oyun ve API Render'da, veritabanı Neon'da, hepsi ücretsiz planda; API'nin boşta uyuması kabul edildi ([ADR 0002](decisions/0002-hosting.md), 7).
- [x] Kayıt şeması ve API sözleşmesi kesinleşti: kayıt belgesi `packages/shared` içinde sürümlü bir tip, bütün uç noktalar [docs/api.md](api.md) dosyasında; kayıt veritabanında hesap başına tek bir `jsonb` belgesi ve sıralama için ayrı bir `xp` sütunu olarak saklanır ([ADR 0001](decisions/0001-save-storage.md), 7.3).

### Açık sorular

- [x] Simülasyonun belirlediği katsayılar (7.2, #142).
- [ ] Tavukların kümesteki yerleşimi (3.4, Görev 4).
- [ ] Alan adının kendisi (ertelendi; PBI-51).
- [ ] Müzik ve ses efekti kaynakları (Görev 4).

### Sonraki sürüm fikirleri

- Tavuk ve otomatik tıklayıcı seviye sayısını artırmak. Üretim ve güç formülleri seviye sayısından bağımsız olduğu için yeni bir seviye yalnızca bir grafik ve tabloda bir satır gerektirir; Seviye 6 tıklayıcı, Seviye 5'lerin birikmesini de çözer.
- Kombo yemi ve Tıklayıcı yemi (3.8).
- Arkadaşın kümesini salt okunur görmek (6.4).

## Ek: Değerlendirilip reddedilen seçenekler

Bu bölüm, aynı tartışmaların yeniden açılmaması için reddedilen seçenekleri ve gerekçelerini kaydeder.

| Seçenek | Gerekçe |
| --- | --- |
| Birleştirme oranı 4 ya da 5 | Seviye 10 için 262.144 ya da 1.953.125 Seviye 1 alım gerekir; tavuklar her prestijde sıfırlandığı için üst seviyelere tek turda ulaşılamaz. |
| Toplu birleştirme düğmesi ya da baştan açık otomatik birleştirme | İlk turun elle oynanması ve mekaniğin öğretilmesi istendi; otomasyon bir ödül olarak sonradan açılıyor. |
| Tek ortak birleştirme düğmesi (önce en düşük seviyedeki üçlüyü birleştiren) | Her seviyenin kendi düğmesi tercih edildi; oyuncu hangi seviyeyi birleştireceğini kendisi seçiyor. "En düşük seviyeden başla" kuralı yalnızca otomatik birleştirmede kaldı. |
| Birleştir düğmesinin kaynak seviyenin satırında olması (Sürüm 5) | Düğme ürettiği seviyenin satırına taşındı: Seviye 1 satırı yalnızca satın almaya ayrılıyor ve telefonda satıra sığıyor; kilitli satır da yeni seviyeyi açan yer oluyor. |
| Birleştir düğmesine bir basışta mümkün olan bütün birleştirmelerin yapılması | Her basışın görünür tek bir adım olması istendi; tek basış = tek üçlü kuralı korundu. |
| Bütün seviye satırlarının baştan görünmesi | Telefonda aynı anda yaklaşık 3 satır görünüyor; erken oyunda gereksiz kaydırma ve boş satırlar oluşur. |
| Otomatik satın alma | Eldeki yumurtayı anında harcar; oyuncu tıklayıcı ya da yem için biriktiremez ve tavuk–tıklayıcı kararı ortadan kalkar. Maks zaten tek basış. |
| Birleştirmeye bedel (ör. yeni tavuğun birkaç saniye üretmemesi) | Birleştirme ücretsiz kalmalı. |
| Kümes kapasitesi ve tıklayıcı yuvası yükseltmeleri | Birleştirme her zaman kârlı olduğu için ek kapasite üretimi artırmaz, yalnızca elle oynayana kolaylık sağlar; otomatik birleştirmeyle tamamen değersizleşir ve altın yumurtayı boşa harcatır. İkisi de sabitlendi (50 ve 25). |
| Tıklayıcı gücünün seviye başına 10 kat büyümesi | Oran 3 ile birleşince elle tıklama çok erken anlamsızlaşır. |
| Fiyatın en yüksek seviyeye göre basamaklı ya da tıklama değerine bağlı olması | Basamaklı fiyat yeni seviyeye ulaşmayı cezalandırır; tıklama değerine bağlı fiyat yalnızca doğrusal büyüme verir. |
| Fiyattaki n'nin kümesteki Seviye 1 karşılığı olması | Ölümler yüzünden kilitlenme pratikte olası değil; alım sayısıyla "2 tane çıkma" yükseltmeleri fiyatı artırmayan saf kazanç olarak kalır. |
| Altın yumurtanın tıklamadan düşmesi (her yumurta için, her tıklama olayı için ya da yalnızca elle tıklamada) | Miktar tıklama değerine bağlanırsa altın yumurta üstel büyüyen ve prestijle katlanan normal yumurtaya bağlanır ve ekonomi patlar; diğer biçimler gereksiz karmaşıklık ve ek hile yüzeyi getirir. |
| Seviye ödülüne ek olarak çok düşük şanslı altın tıklama | Oran düşükse etkisi önemsiz kalır ve sürpriz anını kritik vuruş zaten verir; yüksekse yukarıdaki sorunlar geri gelir. Gerekirse sonradan eklenebilir. |
| Doğrusal (10 × L) ya da sabit seviye ödülü | 2 katına çıkan yükseltme fiyatlarının yanında üst kademelere pratikte ulaşılamaz. |
| Yemlerin altın yumurtayla alınması | Kalıcı yükseltmelerle rekabet eder ve hiç kullanılmaz; normal yumurtanın da harcanacak bir yere ihtiyacı var. |
| Ücretsiz, tamamen kumar yemler | Fiyat olmadan "ne zaman kullanayım" kararı ortadan kalkar ve yem refleks hâline gelir. |
| Yem mekaniğinin tamamen kaldırılması | Oyundaki dört gerçek karardan biridir; düşük öncelikle tutuldu. |
| Ölümün en düşük ya da en yüksek seviyeli tavuğu etkilemesi | En düşük seviyede risk anlamsızlaşır; en yüksek seviyede oyuncu oyundan soğur. |
| Yem fiyatının tıklama değerinin katı, bakiyenin yüzdesi ya da kullanımla artan fiyat olması | Tıklayıcı gelirini görmez, kolayca istismar edilir ya da gelirden bağımsız kalır. |
| Prestij puanının yalnızca turun yumurtasından hesaplanması | Kısa turlar kârlı hâle gelir ve prestij spam'ine yol açar. |
| Çevrimdışı kazancın %50 ile sınırlanması | Oyuncu zaten satın alma ve birleştirme için dönmek zorunda; idle tarafını gereksiz yere cezalandırır. |
| İlk sürümde yalnızca Google + misafir girişi | Parolalı giriş ve e-postayla sıfırlama ilk sürümde tutuldu. |
| Altın yumurta ve prestij puanının yalnızca sunucuda hesaplanması | İstemcinin göndermesi ve sunucunun kontrol etmesi tercih edildi. |
| Makullük sınırını aşan kaydın reddedilmesi | Formüldeki bir hata dürüst oyuncunun ilerlemesini silebilir; kayıt kabul edilip işaretleniyor. |
| Başarımların yalnızca rozet olması | Küçük ve sınırlı bir altın yumurta ödülü tercih edildi. |
| Sunucu için FastAPI | Formüllerin istemci ve sunucuda iki kez yazılması gerekirdi; Node.js ile tek bir ortak TypeScript modülü kullanılıyor. |
| Üstel fiyat eğrisi (taban × 1,005ⁿ, Sürüm 2–6) | Her seviye 3 kat alım gerektirdiği için maliyet üstelin üstünde büyür: prestij ~7 dakikada gelir, Seviye 9–10'a hiç ulaşılamaz (3.6). |
| Fiyat eğrisinde üs 1 ya da 1,5 | Üs 1'de Seviye 10'a ilk turda 3 saatte ulaşılır ve hedefler çabuk tükenir; 1,5 de geç turlarda Seviye 10'u birkaç saate indirir. |
| Yemin bekleme süresiz olması | Ortalama getirisi pozitif olduğu için yem her dakika tekrarlanan bir işe dönüşür. |
| Prestijin T'den ayrı tutulup her formülde ayrıca çarpılması | Her yeni formülde prestiji eklemeyi unutma riski taşır; Sürüm 6'daki çevrimdışı formül hatası bu türdendi. |
| Türkçe oyun arayüzü ve Türkçe sayı kısaltmaları | Oyunun İngilizce olmasına karar verildi. |
| Kullanıcı adlarında Türkçe harfler | Büyük/küçük harfe duyarsız karşılaştırmada "I / ı / i" sorunu yüzünden aynı ad cihaza göre farklı sayılabilir. |
| Zorunlu eğitim bölümü ve ilk açılışta giriş ekranı | Uzun eğitimler genellikle atlanır; giriş ekranı yeni oyuncuların önemli bir kısmının oyunu görmeden ayrılmasına yol açar. |
| Her seviye için ayrı çizim | Stiller birbirini tutmaz ve küçük boyutta seviyeler ayırt edilemez. |
| İlk oyuncu testinin Görev 5'te yapılması | Fiyat eğrisindeki hata gibi sorunlar dönemin sonunda ortaya çıkardı. |

import json,re,hashlib,base64
K=['dl','sup','badge','h1','lead','shots_t','shots_p','feat_t','steps_t','s1t','s1','s2t','s2','s3t','s3','priv_t','priv','faq_t','q1','a1','q2','a2','q3','a3','q4','a4','note','ct','pr','title']
L={}
L['en']=dict(n='English',d='ltr',dl='Download for Android',sup='Support',badge='Android TV · Android · Samsung · LG',
h1='The fast, simple player for your own playlists',lead='Lupo Player plays the M3U playlists and Xtream Codes accounts you add yourself — with a TV guide, favourites and a design made for the remote.',
shots_t='Made for the remote',shots_p='Large, clear screens and quick navigation with the arrow keys and OK. Everything you change is saved right away.',
feat_t='Everything you need to watch comfortably',
f1t='Your playlists',f1='M3U / M3U8 links and files, plus Xtream Codes logins.',
f2t='TV guide',f2='Programme info and a schedule for every channel (EPG).',
f3t='Archive',f3='Watch past programmes, if your provider supports it.',
f4t='Audio and subtitles',f4='Several audio tracks and subtitles, including picture (DVB) subtitles.',
f5t='4K and HDR',f5='Smooth playback with frame-rate matching and its own decoder for difficult channels.',
f6t='Quick control',f6='Favourites, number input, previous-channel button and a side channel list.',
f7t='Parental control',f7='PIN protection for 18+ channels and folders.',
f8t='Encrypted backup',f8='Move all your settings to another TV in a minute.',
steps_t='Start in three steps',s1t='Install',s1='Get Lupo Player on your TV, phone or tablet.',s2t='Add your playlist',s2='Paste a link, pick a file or enter your Xtream Codes login.',s3t='Watch',s3='Open channels, check the guide and save your favourites.',
priv_t='Private by design',priv='No accounts, no ads, no tracking. Your playlists, passwords and settings stay on your device.',
faq_t='Questions',q1='Does Lupo Player include channels?',a1='No. It is only a player. You add your own playlist or subscription from a provider.',q2='Is it free?',a2='Yes, the app is free.',q3='Which devices are supported?',a3='Android TV and Google TV, Android phones and tablets, and Samsung and LG smart TVs. Some features differ between versions.',q4='Do you collect my data?',a4='No. There are no accounts, ads or analytics. Read the Privacy Policy for details.',
note='Lupo Player is a media player only. It does not include any channels, playlists or content. You need your own playlist or subscription from a provider. Use the app only with content you have the right to watch.',ct='Contact',pr='Privacy Policy',title='Lupo Player — the player for your own playlists')
L['ru']=dict(n='Русский',d='ltr',dl='Скачать для Android',sup='Поддержка',badge='Android TV · Android · Samsung · LG',
h1='Быстрый и простой плеер для ваших плейлистов',lead='Lupo Player показывает плейлисты M3U и аккаунты Xtream Codes, которые вы добавляете сами: с телепрограммой, избранным и дизайном, сделанным под пульт.',
shots_t='Сделан под пульт',shots_p='Крупные понятные экраны и быстрое управление стрелками и кнопкой OK. Всё, что вы меняете, сохраняется сразу.',
feat_t='Всё, чтобы смотреть с удобством',
f1t='Ваши плейлисты',f1='Ссылки и файлы M3U / M3U8, а также вход по Xtream Codes.',
f2t='Телепрограмма',f2='Описание передач и расписание каждого канала (EPG).',
f3t='Архив',f3='Смотрите прошедшие передачи, если их поддерживает ваш провайдер.',
f4t='Звук и субтитры',f4='Несколько звуковых дорожек и субтитры, включая субтитры-картинки (DVB).',
f5t='4K и HDR',f5='Плавный показ с подстройкой частоты кадров и собственный декодер для сложных каналов.',
f6t='Быстрое управление',f6='Избранное, ввод номера канала, кнопка «предыдущий канал» и список каналов сбоку.',
f7t='Родительский контроль',f7='PIN-код для каналов и папок 18+.',
f8t='Зашифрованная копия',f8='Перенесите все настройки на другой телевизор за минуту.',
steps_t='Начните за три шага',s1t='Установите',s1='Поставьте Lupo Player на телевизор, телефон или планшет.',s2t='Добавьте плейлист',s2='Вставьте ссылку, выберите файл или введите данные Xtream Codes.',s3t='Смотрите',s3='Открывайте каналы, смотрите программу и сохраняйте избранное.',
priv_t='Приватность по умолчанию',priv='Без учётных записей, рекламы и слежки. Ваши плейлисты, пароли и настройки хранятся только на вашем устройстве.',
faq_t='Вопросы',q1='Есть ли в Lupo Player каналы?',a1='Нет. Это только плеер. Вы добавляете свой плейлист или подписку у провайдера.',q2='Это бесплатно?',a2='Да, приложение бесплатное.',q3='Какие устройства поддерживаются?',a3='Android TV и Google TV, телефоны и планшеты на Android, телевизоры Samsung и LG. В разных версиях возможности немного отличаются.',q4='Вы собираете мои данные?',a4='Нет. В приложении нет учётных записей, рекламы и аналитики. Подробности — в политике конфиденциальности.',
note='Lupo Player — только плеер. В нём нет каналов, плейлистов и контента. Нужен свой плейлист или подписка у провайдера. Используйте приложение только с тем контентом, который вы имеете право смотреть.',ct='Связь',pr='Политика конфиденциальности',title='Lupo Player — плеер для ваших плейлистов')
L['he']=dict(n='עברית',d='rtl',dl='הורדה לאנדרואיד',sup='תמיכה',badge='Android TV · Android · Samsung · LG',
h1='הנגן המהיר והפשוט לרשימות ההשמעה שלכם',lead='Lupo Player מנגן רשימות M3U וחשבונות Xtream Codes שאתם מוסיפים בעצמכם — עם מדריך שידורים, מועדפים ועיצוב שמותאם לשלט.',
shots_t='מותאם לשלט',shots_p='מסכים גדולים וברורים וניווט מהיר עם החצים ו-OK. כל שינוי נשמר מיד.',
feat_t='כל מה שצריך כדי לצפות בנוחות',
f1t='הרשימות שלכם',f1='קישורים וקבצי M3U / M3U8, וגם כניסה עם Xtream Codes.',
f2t='מדריך שידורים',f2='מידע על התוכניות ולוח שידורים לכל ערוץ (EPG).',
f3t='ארכיון',f3='צפייה בתוכניות שעברו, אם הספק שלכם תומך בכך.',
f4t='שמע וכתוביות',f4='כמה ערוצי שמע וכתוביות, כולל כתוביות תמונה (DVB).',
f5t='4K ו-HDR',f5='ניגון חלק עם התאמת קצב פריימים ומפענח משלו לערוצים קשים.',
f6t='שליטה מהירה',f6='מועדפים, הקלדת מספר ערוץ, כפתור ערוץ קודם ורשימת ערוצים בצד.',
f7t='בקרת הורים',f7='הגנת PIN לערוצים ולתיקיות למבוגרים.',
f8t='גיבוי מוצפן',f8='העבירו את כל ההגדרות לטלוויזיה אחרת בדקה.',
steps_t='מתחילים בשלושה צעדים',s1t='מתקינים',s1='מתקינים את Lupo Player בטלוויזיה, בטלפון או בטאבלט.',s2t='מוסיפים רשימה',s2='מדביקים קישור, בוחרים קובץ או מזינים כניסה של Xtream Codes.',s3t='צופים',s3='פותחים ערוצים, בודקים את המדריך ושומרים מועדפים.',
priv_t='פרטיות כברירת מחדל',priv='בלי חשבונות, בלי פרסומות ובלי מעקב. הרשימות, הסיסמאות וההגדרות נשארים רק במכשיר שלכם.',
faq_t='שאלות',q1='האם יש ערוצים ב-Lupo Player?',a1='לא. זה נגן בלבד. אתם מוסיפים רשימה או מנוי משלכם אצל ספק.',q2='האם זה בחינם?',a2='כן, האפליקציה חינמית.',q3='אילו מכשירים נתמכים?',a3='Android TV ו-Google TV, טלפונים וטאבלטים של אנדרואיד, וטלוויזיות Samsung ו-LG. יש הבדלים קלים ביכולות בין הגרסאות.',q4='האם אתם אוספים עליי מידע?',a4='לא. אין חשבונות, פרסומות או ניתוח נתונים. הפרטים במדיניות הפרטיות.',
note='Lupo Player הוא נגן בלבד. אין בו ערוצים, רשימות השמעה או תוכן. צריך רשימה או מנוי משלכם אצל ספק. השתמשו באפליקציה רק בתוכן שיש לכם זכות לצפות בו.',ct='יצירת קשר',pr='מדיניות פרטיות',title='Lupo Player — הנגן לרשימות ההשמעה שלכם')
L['ar']=dict(n='العربية',d='rtl',dl='تنزيل لأجهزة أندرويد',sup='الدعم',badge='Android TV · Android · Samsung · LG',
h1='المشغّل السريع والبسيط لقوائم التشغيل الخاصة بك',lead='يشغّل Lupo Player قوائم M3U وحسابات Xtream Codes التي تضيفها بنفسك — مع دليل البرامج والمفضلة وتصميم مناسب للريموت.',
shots_t='مصمّم للريموت',shots_p='شاشات كبيرة وواضحة وتنقّل سريع بالأسهم وزر OK. كل تغيير تجريه يُحفظ فورًا.',
feat_t='كل ما تحتاجه لمشاهدة مريحة',
f1t='قوائمك',f1='روابط وملفات M3U / M3U8، إضافةً إلى تسجيل الدخول بـ Xtream Codes.',
f2t='دليل البرامج',f2='معلومات عن البرامج وجدول لكل قناة (EPG).',
f3t='الأرشيف',f3='شاهد البرامج السابقة إذا كان المزوّد يدعم ذلك.',
f4t='الصوت والترجمة',f4='عدة مسارات صوتية وترجمات، بما فيها ترجمات الصور (DVB).',
f5t='4K وHDR',f5='تشغيل سلس مع مطابقة معدل الإطارات ومفكّك ترميز خاص للقنوات الصعبة.',
f6t='تحكّم سريع',f6='المفضلة، إدخال رقم القناة، زر القناة السابقة وقائمة قنوات جانبية.',
f7t='الرقابة الأبوية',f7='حماية برمز PIN للقنوات والمجلدات الخاصة بالكبار.',
f8t='نسخة احتياطية مشفّرة',f8='انقل جميع إعداداتك إلى تلفزيون آخر في دقيقة.',
steps_t='ابدأ في ثلاث خطوات',s1t='ثبّت',s1='ثبّت Lupo Player على التلفزيون أو الهاتف أو اللوحي.',s2t='أضف قائمتك',s2='الصق رابطًا أو اختر ملفًا أو أدخل بيانات Xtream Codes.',s3t='شاهد',s3='افتح القنوات وتصفّح الدليل واحفظ مفضلتك.',
priv_t='خصوصية افتراضيًا',priv='بلا حسابات ولا إعلانات ولا تتبّع. قوائمك وكلمات مرورك وإعداداتك تبقى على جهازك فقط.',
faq_t='أسئلة',q1='هل يتضمن Lupo Player قنوات؟',a1='لا. هو مشغّل فقط. تضيف قائمتك أو اشتراكك الخاص من مزوّد.',q2='هل هو مجاني؟',a2='نعم، التطبيق مجاني.',q3='ما الأجهزة المدعومة؟',a3='Android TV وGoogle TV وهواتف أندرويد واللوحيات وتلفزيونات Samsung وLG الذكية. تختلف بعض الميزات بين الإصدارات.',q4='هل تجمعون بياناتي؟',a4='لا. لا توجد حسابات أو إعلانات أو تحليلات. التفاصيل في سياسة الخصوصية.',
note='Lupo Player مشغّل وسائط فقط. لا يحتوي على أي قنوات أو قوائم تشغيل أو محتوى. تحتاج إلى قائمة تشغيل أو اشتراك خاص بك لدى مزوّد. استخدم التطبيق فقط مع المحتوى الذي يحق لك مشاهدته.',ct='التواصل',pr='سياسة الخصوصية',title='Lupo Player — مشغّل لقوائم التشغيل الخاصة بك')
L['fr']=dict(n='Français',d='ltr',dl='Télécharger pour Android',sup='Assistance',badge='Android TV · Android · Samsung · LG',
h1='Le lecteur rapide et simple pour vos propres listes',lead='Lupo Player lit les listes M3U et les comptes Xtream Codes que vous ajoutez vous-même, avec guide des programmes, favoris et une interface pensée pour la télécommande.',
shots_t='Pensé pour la télécommande',shots_p='Écrans grands et lisibles, navigation rapide avec les flèches et OK. Tout ce que vous modifiez est enregistré aussitôt.',
feat_t='Tout pour regarder confortablement',
f1t='Vos listes',f1='Liens et fichiers M3U / M3U8, ainsi que les identifiants Xtream Codes.',
f2t='Guide des programmes',f2='Informations sur les émissions et programme de chaque chaîne (EPG).',
f3t='Archive',f3='Regardez les émissions passées, si votre fournisseur le permet.',
f4t='Audio et sous-titres',f4='Plusieurs pistes audio et sous-titres, y compris les sous-titres image (DVB).',
f5t='4K et HDR',f5='Lecture fluide avec adaptation de la fréquence d’images et décodeur dédié pour les chaînes difficiles.',
f6t='Commande rapide',f6='Favoris, saisie du numéro, touche chaîne précédente et liste latérale des chaînes.',
f7t='Contrôle parental',f7='Code PIN pour les chaînes et dossiers 18+.',
f8t='Sauvegarde chiffrée',f8='Transférez tous vos réglages vers un autre téléviseur en une minute.',
steps_t='Démarrez en trois étapes',s1t='Installez',s1='Installez Lupo Player sur votre téléviseur, téléphone ou tablette.',s2t='Ajoutez votre liste',s2='Collez un lien, choisissez un fichier ou saisissez vos identifiants Xtream Codes.',s3t='Regardez',s3='Ouvrez les chaînes, consultez le guide et enregistrez vos favoris.',
priv_t='Confidentialité par conception',priv='Pas de compte, pas de publicité, pas de suivi. Vos listes, mots de passe et réglages restent sur votre appareil.',
faq_t='Questions',q1='Lupo Player contient-il des chaînes ?',a1='Non. C’est uniquement un lecteur. Vous ajoutez votre propre liste ou abonnement auprès d’un fournisseur.',q2='Est-ce gratuit ?',a2='Oui, l’application est gratuite.',q3='Quels appareils sont pris en charge ?',a3='Android TV et Google TV, téléphones et tablettes Android, téléviseurs Samsung et LG. Certaines fonctions diffèrent selon les versions.',q4='Collectez-vous mes données ?',a4='Non. Pas de compte, de publicité ni d’analyse. Détails dans la politique de confidentialité.',
note='Lupo Player est uniquement un lecteur multimédia. Il ne contient aucune chaîne, liste ni contenu. Il vous faut votre propre liste ou abonnement auprès d’un fournisseur. Utilisez l’application uniquement avec des contenus que vous avez le droit de regarder.',ct='Contact',pr='Politique de confidentialité',title='Lupo Player — le lecteur pour vos propres listes')
L['it']=dict(n='Italiano',d='ltr',dl='Scarica per Android',sup='Assistenza',badge='Android TV · Android · Samsung · LG',
h1='Il lettore veloce e semplice per le tue liste',lead='Lupo Player riproduce le liste M3U e gli account Xtream Codes che aggiungi tu, con guida TV, preferiti e un design pensato per il telecomando.',
shots_t='Pensato per il telecomando',shots_p='Schermate grandi e chiare, navigazione rapida con le frecce e OK. Ogni modifica viene salvata subito.',
feat_t='Tutto per guardare comodamente',
f1t='Le tue liste',f1='Link e file M3U / M3U8, più l’accesso con Xtream Codes.',
f2t='Guida TV',f2='Informazioni sui programmi e palinsesto di ogni canale (EPG).',
f3t='Archivio',f3='Guarda i programmi passati, se il tuo fornitore lo supporta.',
f4t='Audio e sottotitoli',f4='Più tracce audio e sottotitoli, anche quelli a immagini (DVB).',
f5t='4K e HDR',f5='Riproduzione fluida con adattamento della frequenza dei fotogrammi e decoder dedicato per i canali difficili.',
f6t='Controllo rapido',f6='Preferiti, inserimento del numero, tasto canale precedente ed elenco canali laterale.',
f7t='Controllo parentale',f7='PIN per canali e cartelle 18+.',
f8t='Backup cifrato',f8='Sposta tutte le impostazioni su un altro TV in un minuto.',
steps_t='Parti in tre passi',s1t='Installa',s1='Installa Lupo Player su TV, telefono o tablet.',s2t='Aggiungi la tua lista',s2='Incolla un link, scegli un file o inserisci l’accesso Xtream Codes.',s3t='Guarda',s3='Apri i canali, consulta la guida e salva i preferiti.',
priv_t='Privacy fin dall’inizio',priv='Nessun account, nessuna pubblicità, nessun tracciamento. Liste, password e impostazioni restano sul tuo dispositivo.',
faq_t='Domande',q1='Lupo Player include dei canali?',a1='No. È solo un lettore. Aggiungi la tua lista o il tuo abbonamento presso un fornitore.',q2='È gratuito?',a2='Sì, l’app è gratuita.',q3='Quali dispositivi sono supportati?',a3='Android TV e Google TV, telefoni e tablet Android, smart TV Samsung e LG. Alcune funzioni cambiano tra le versioni.',q4='Raccogliete i miei dati?',a4='No. Nessun account, pubblicità o analisi. I dettagli sono nell’informativa sulla privacy.',
note='Lupo Player è solo un lettore multimediale. Non include canali, liste o contenuti. Ti servono una tua lista o un abbonamento presso un fornitore. Usa l’app solo con contenuti che hai il diritto di guardare.',ct='Contatti',pr='Informativa sulla privacy',title='Lupo Player — il lettore per le tue liste')
L['ja']=dict(n='日本語',d='ltr',dl='Android版をダウンロード',sup='サポート',badge='Android TV · Android · Samsung · LG',
h1='あなた自身のプレイリストのための、速くてシンプルなプレーヤー',lead='Lupo Playerは、ご自身で追加したM3UプレイリストやXtream Codesアカウントを再生します。番組表、お気に入り、リモコン向けのデザインを備えています。',
shots_t='リモコンのために設計',shots_p='大きくて見やすい画面と、矢印キーとOKで素早く操作。変更はすぐに保存されます。',
feat_t='快適に視聴するための機能',
f1t='あなたのプレイリスト',f1='M3U / M3U8のリンクとファイル、Xtream Codesのログインに対応。',
f2t='番組表',f2='番組情報と各チャンネルのスケジュール（EPG）。',
f3t='アーカイブ',f3='プロバイダーが対応していれば、過去の番組を視聴できます。',
f4t='音声と字幕',f4='複数の音声トラックと字幕（画像字幕DVBを含む）。',
f5t='4KとHDR',f5='フレームレート調整と、難しいチャンネル向けの独自デコーダーでなめらかに再生。',
f6t='素早い操作',f6='お気に入り、番号入力、前のチャンネルボタン、サイドチャンネルリスト。',
f7t='ペアレンタルコントロール',f7='18歳以上向けのチャンネルとフォルダーをPINで保護。',
f8t='暗号化バックアップ',f8='すべての設定を1分で別のテレビへ移せます。',
steps_t='3ステップで開始',s1t='インストール',s1='テレビ、スマートフォン、タブレットにLupo Playerを入れます。',s2t='プレイリストを追加',s2='リンクを貼り付けるか、ファイルを選ぶか、Xtream Codesのログイン情報を入力します。',s3t='視聴',s3='チャンネルを開き、番組表を確認し、お気に入りを保存します。',
priv_t='プライバシーを最優先',priv='アカウント、広告、追跡はありません。プレイリスト、パスワード、設定はお使いの端末にのみ保存されます。',
faq_t='よくある質問',q1='Lupo Playerにチャンネルは含まれますか？',a1='いいえ。プレーヤーのみです。プロバイダーのご自身のプレイリストまたは契約を追加してください。',q2='無料ですか？',a2='はい、アプリは無料です。',q3='対応機器は？',a3='Android TV、Google TV、Androidスマートフォン・タブレット、SamsungとLGのスマートテレビ。バージョンによって一部機能が異なります。',q4='データを収集しますか？',a4='いいえ。アカウント、広告、分析はありません。詳細はプライバシーポリシーをご覧ください。',
note='Lupo Playerはメディアプレーヤーのみです。チャンネル、プレイリスト、コンテンツは含まれていません。プロバイダーのご自身のプレイリストまたは契約が必要です。視聴する権利のあるコンテンツにのみご利用ください。',ct='お問い合わせ',pr='プライバシーポリシー',title='Lupo Player — 自分のプレイリストのためのプレーヤー')
L['ko']=dict(n='한국어',d='ltr',dl='Android용 다운로드',sup='지원',badge='Android TV · Android · Samsung · LG',
h1='내 재생목록을 위한 빠르고 간단한 플레이어',lead='Lupo Player는 직접 추가한 M3U 재생목록과 Xtream Codes 계정을 재생합니다. 방송 편성표, 즐겨찾기, 리모컨에 맞춘 디자인을 갖췄습니다.',
shots_t='리모컨에 맞춘 설계',shots_p='크고 선명한 화면, 방향키와 OK로 빠른 탐색. 바꾼 내용은 바로 저장됩니다.',
feat_t='편하게 시청하는 데 필요한 모든 것',
f1t='내 재생목록',f1='M3U / M3U8 링크와 파일, Xtream Codes 로그인.',
f2t='방송 편성표',f2='프로그램 정보와 채널별 편성표(EPG).',
f3t='아카이브',f3='공급자가 지원하면 지난 방송을 볼 수 있습니다.',
f4t='오디오와 자막',f4='여러 오디오 트랙과 자막, 이미지 자막(DVB) 포함.',
f5t='4K와 HDR',f5='프레임 속도 맞춤과 어려운 채널용 자체 디코더로 부드럽게 재생.',
f6t='빠른 조작',f6='즐겨찾기, 번호 입력, 이전 채널 버튼, 측면 채널 목록.',
f7t='자녀 보호',f7='19세 이상 채널과 폴더를 PIN으로 보호.',
f8t='암호화 백업',f8='모든 설정을 1분 만에 다른 TV로 옮길 수 있습니다.',
steps_t='세 단계로 시작',s1t='설치',s1='TV, 휴대폰, 태블릿에 Lupo Player를 설치하세요.',s2t='재생목록 추가',s2='링크를 붙여넣거나 파일을 고르거나 Xtream Codes 로그인 정보를 입력하세요.',s3t='시청',s3='채널을 열고 편성표를 확인하고 즐겨찾기를 저장하세요.',
priv_t='처음부터 프라이버시',priv='계정, 광고, 추적이 없습니다. 재생목록, 비밀번호, 설정은 기기에만 저장됩니다.',
faq_t='자주 묻는 질문',q1='Lupo Player에 채널이 포함되어 있나요?',a1='아니요. 플레이어일 뿐입니다. 공급자에게서 받은 본인의 재생목록이나 구독을 추가하세요.',q2='무료인가요?',a2='네, 앱은 무료입니다.',q3='어떤 기기를 지원하나요?',a3='Android TV, Google TV, Android 휴대폰과 태블릿, Samsung 및 LG 스마트 TV. 버전에 따라 일부 기능이 다릅니다.',q4='내 데이터를 수집하나요?',a4='아니요. 계정, 광고, 분석이 없습니다. 자세한 내용은 개인정보 처리방침을 보세요.',
note='Lupo Player는 미디어 플레이어일 뿐입니다. 채널, 재생목록, 콘텐츠는 포함되어 있지 않습니다. 공급자에게서 받은 본인의 재생목록이나 구독이 필요합니다. 시청할 권리가 있는 콘텐츠에만 사용하세요.',ct='문의',pr='개인정보 처리방침',title='Lupo Player — 내 재생목록용 플레이어')
L['zh']=dict(n='中文',d='ltr',dl='下载 Android 版',sup='支持',badge='Android TV · Android · Samsung · LG',
h1='快速简单的播放器，播放您自己的播放列表',lead='Lupo Player 可播放您自己添加的 M3U 播放列表和 Xtream Codes 账户，提供电视节目指南、收藏夹，以及专为遥控器设计的界面。',
shots_t='专为遥控器设计',shots_p='大而清晰的界面，用方向键和 OK 键快速操作。您所做的更改会立即保存。',
feat_t='舒适观看所需的一切',
f1t='您的播放列表',f1='支持 M3U / M3U8 链接和文件，以及 Xtream Codes 登录。',
f2t='电视节目指南',f2='节目信息和每个频道的节目表（EPG）。',
f3t='回看存档',f3='如果服务商支持，可以回看过去的节目。',
f4t='音频和字幕',f4='多音轨和字幕，包括图片字幕（DVB）。',
f5t='4K 和 HDR',f5='帧率匹配，并为困难频道提供自带解码器，播放流畅。',
f6t='快速操作',f6='收藏夹、数字选台、上一频道键和侧边频道列表。',
f7t='家长控制',f7='用 PIN 码保护 18+ 频道和文件夹。',
f8t='加密备份',f8='一分钟内把所有设置迁移到另一台电视。',
steps_t='三步开始',s1t='安装',s1='在电视、手机或平板上安装 Lupo Player。',s2t='添加播放列表',s2='粘贴链接、选择文件，或输入 Xtream Codes 登录信息。',s3t='观看',s3='打开频道，查看节目指南，保存收藏。',
priv_t='默认注重隐私',priv='没有账户、广告和跟踪。您的播放列表、密码和设置只保存在您的设备上。',
faq_t='常见问题',q1='Lupo Player 自带频道吗？',a1='不带。它只是播放器。您需要添加自己的播放列表或服务商的订阅。',q2='免费吗？',a2='是的，应用免费。',q3='支持哪些设备？',a3='Android TV 和 Google TV、Android 手机和平板、三星和 LG 智能电视。各版本的部分功能略有不同。',q4='你们会收集我的数据吗？',a4='不会。没有账户、广告或分析。详情请见隐私政策。',
note='Lupo Player 仅是一个媒体播放器，不包含任何频道、播放列表或内容。您需要自己的播放列表或服务商的订阅。请仅用于您有权观看的内容。',ct='联系方式',pr='隐私政策',title='Lupo Player — 您自己的播放列表播放器')
FE=json.load(open('features.json',encoding='utf-8'))
import re as _re
for k,v in L.items():
    for i in range(1,9):
        v.pop('f%dt'%i,None);v.pop('f%d'%i,None)
    v['F']=FE[k]['items'];v['feat_sub']=FE[k]['sub'];v['feat_foot']=FE[k]['foot']
for k,v in L.items():
    miss=[x for x in K+['n','d'] if x not in v]; assert not miss,(k,miss)
import extra_langs
for k,v in extra_langs.X.items():
    d=dict(v); L[k]=d
FLAGS={'en':'gb','ru':'ru','uk':'ua','bg':'bg','cs':'cz','pl':'pl','kk':'kz','uz':'uz','fr':'fr','it':'it','ja':'jp','ko':'kr','zh':'cn','ar':'ae','he':'il'}
ORDER=['en','ru','uk','bg','cs','pl','kk','uz','fr','it','ja','ko','zh','ar','he']
for k in ORDER:
    v=L[k]; v.pop('flag',None)
    miss=[x for x in K+['n','d'] if x not in v]; assert not miss,(k,miss)
import a11y_langs as AY
for k in ORDER:
    v=L[k]
    for kk,val in zip(AY.KEYS,AY.A[k]): v[kk]=val
    if k in AY.ST: v['ST']=AY.ST[k]
# 19.12 (Марк): кнопка «Скачать для Linux» (ведёт на /linux — всегда последняя версия)
DLL={'en':'Download for Linux','ru':'Скачать для Linux','uk':'Завантажити для Linux','bg':'Изтегляне за Linux','cs':'Stáhnout pro Linux','pl':'Pobierz na Linuksa','kk':'Linux үшін жүктеу','uz':'Linux uchun yuklab olish','fr':'Télécharger pour Linux','it':'Scarica per Linux','ja':'Linux版をダウンロード','ko':'Linux용 다운로드','zh':'下载 Linux 版','ar':'تنزيل لنظام لينكس','he':'הורדה ללינוקס'}
for k in ORDER: L[k]['dll']=DLL[k]
ALT=json.load(open('alts.json',encoding='utf-8'))
for k in ORDER:
    L[k]['alt1'],L[k]['alt2'],L[k]['alt3']=ALT[k]
# 20.12 (Марк): отзывы о программе (показываются после одобрения в админке)
RVK=['rv_t','rv_add','rv_name','rv_stars','rv_text','rv_send','rv_cancel','rv_ok','rv_err','rv_of']
RVT={
'en':['Reviews','Leave a review','Your name','Rating','Your review','Send','Cancel','Thank you! Your review will appear on the site after it is checked.','Could not send. Please try again later.','{n} of 5'],
'ru':['Отзывы','Оставить отзыв','Ваше имя','Оценка','Ваш отзыв','Отправить','Отмена','Спасибо! Отзыв появится на сайте после проверки.','Не удалось отправить. Попробуйте позже.','{n} из 5'],
'uk':['Відгуки','Залишити відгук','Ваше ім’я','Оцінка','Ваш відгук','Надіслати','Скасувати','Дякуємо! Відгук з’явиться на сайті після перевірки.','Не вдалося надіслати. Спробуйте пізніше.','{n} з 5'],
'bg':['Отзиви','Оставете отзив','Вашето име','Оценка','Вашият отзив','Изпрати','Отказ','Благодарим! Отзивът ще се появи на сайта след проверка.','Изпращането не бе успешно. Опитайте по-късно.','{n} от 5'],
'cs':['Recenze','Napsat recenzi','Vaše jméno','Hodnocení','Vaše recenze','Odeslat','Zrušit','Děkujeme! Recenze se na webu objeví po kontrole.','Odeslání se nezdařilo. Zkuste to později.','{n} z 5'],
'pl':['Opinie','Dodaj opinię','Twoje imię','Ocena','Twoja opinia','Wyślij','Anuluj','Dziękujemy! Opinia pojawi się na stronie po sprawdzeniu.','Nie udało się wysłać. Spróbuj później.','{n} z 5'],
'kk':['Пікірлер','Пікір қалдыру','Атыңыз','Баға','Пікіріңіз','Жіберу','Болдырмау','Рақмет! Пікіріңіз тексерілгеннен кейін сайтта шығады.','Жіберу мүмкін болмады. Кейінірек қайталап көріңіз.','5-тен {n}'],
'uz':['Fikrlar','Fikr qoldirish','Ismingiz','Baho','Fikringiz','Yuborish','Bekor qilish','Rahmat! Fikringiz tekshiruvdan so‘ng saytda paydo bo‘ladi.','Yuborib bo‘lmadi. Keyinroq qayta urinib ko‘ring.','5 dan {n}'],
'fr':['Avis','Laisser un avis','Votre nom','Note','Votre avis','Envoyer','Annuler','Merci ! Votre avis apparaîtra sur le site après vérification.','Envoi impossible. Veuillez réessayer plus tard.','{n} sur 5'],
'it':['Recensioni','Lascia una recensione','Il tuo nome','Voto','La tua recensione','Invia','Annulla','Grazie! La recensione apparirà sul sito dopo la verifica.','Invio non riuscito. Riprova più tardi.','{n} su 5'],
'ja':['レビュー','レビューを書く','お名前','評価','レビュー','送信','キャンセル','ありがとうございます！レビューは確認後にサイトに掲載されます。','送信できませんでした。しばらくしてからもう一度お試しください。','5段階中{n}'],
'ko':['리뷰','리뷰 남기기','이름','평점','리뷰 내용','보내기','취소','감사합니다! 리뷰는 확인 후 사이트에 표시됩니다.','보내지 못했습니다. 잠시 후 다시 시도해 주세요.','5점 중 {n}점'],
'zh':['用户评价','写评价','您的名字','评分','您的评价','发送','取消','谢谢！评价经审核后会显示在网站上。','发送失败，请稍后再试。','{n}/5 分'],
'ar':['آراء المستخدمين','اكتب رأيك','اسمك','التقييم','رأيك','إرسال','إلغاء','شكرًا لك! سيظهر رأيك على الموقع بعد مراجعته.','تعذّر الإرسال. يُرجى المحاولة لاحقًا.','{n} من 5'],
'he':['חוות דעת','כתבו חוות דעת','השם שלכם','דירוג','חוות הדעת שלכם','שליחה','ביטול','תודה! חוות הדעת תופיע באתר אחרי בדיקה.','השליחה נכשלה. נסו שוב מאוחר יותר.','{n} מתוך 5'],
}
for k in ORDER: L[k].update(dict(zip(RVK,RVT[k])))
TPL=open('template.html',encoding='utf-8').read().replace('__ORDER__',json.dumps(ORDER)).replace('__FLAGS__',json.dumps(FLAGS))
html=TPL.replace('__T__',json.dumps(L,ensure_ascii=False,separators=(',',':')))
open('index.html','w',encoding='utf-8').write(html)
st=re.search(r'<style>(.*?)</style>',html,re.S).group(1)
sc=re.search(r'<script>(.*?)</script>',html,re.S).group(1)
H=lambda s:"'sha256-"+base64.b64encode(hashlib.sha256(s.encode()).digest()).decode()+"'"
csp="default-src 'none'; img-src 'self'; style-src "+H(st)+"; script-src "+H(sc)+"; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
hx=hashlib.sha256(html.encode()).hexdigest()
json.dump({'csp':csp,'sha':hx},open('meta.json','w'))
print(len(html),hx);print(csp)

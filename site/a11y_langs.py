# -*- coding: utf-8 -*-
KEYS=['skip','alt1','alt2','a11y','a_title','a_plus','a_minus','a_contrast','a_gray','a_links','a_font','a_reset','a_close','a_stmt']
A={
'en':['Skip to main content','Channel list screen of the Lupo Player app','Settings screen of the Lupo Player app','Accessibility','Accessibility tools','Larger text','Smaller text','High contrast','Grayscale','Underline links','Readable font','Reset','Close','Accessibility statement'],
'ru':['Перейти к основному содержимому','Экран списка каналов в приложении Lupo Player','Экран настроек в приложении Lupo Player','Доступность','Специальные возможности','Крупнее текст','Мельче текст','Высокая контрастность','Оттенки серого','Подчеркнуть ссылки','Читаемый шрифт','Сбросить','Закрыть','Декларация о доступности'],
'uk':['Перейти до основного вмісту','Екран списку каналів у застосунку Lupo Player','Екран налаштувань у застосунку Lupo Player','Доступність','Спеціальні можливості','Збільшити текст','Зменшити текст','Висока контрастність','Відтінки сірого','Підкреслити посилання','Читабельний шрифт','Скинути','Закрити','Декларація про доступність'],
'bg':['Към основното съдържание','Екран със списък на каналите в приложението Lupo Player','Екран с настройки в приложението Lupo Player','Достъпност','Специални възможности','По-едър текст','По-дребен текст','Висок контраст','Нюанси на сивото','Подчертаване на връзките','Четим шрифт','Нулиране','Затваряне','Декларация за достъпност'],
'cs':['Přeskočit na hlavní obsah','Obrazovka se seznamem kanálů v aplikaci Lupo Player','Obrazovka nastavení v aplikaci Lupo Player','Přístupnost','Nástroje přístupnosti','Větší text','Menší text','Vysoký kontrast','Odstíny šedi','Podtrhnout odkazy','Čitelné písmo','Obnovit','Zavřít','Prohlášení o přístupnosti'],
'pl':['Przejdź do głównej treści','Ekran listy kanałów w aplikacji Lupo Player','Ekran ustawień w aplikacji Lupo Player','Dostępność','Narzędzia dostępności','Większy tekst','Mniejszy tekst','Wysoki kontrast','Skala szarości','Podkreśl linki','Czytelna czcionka','Resetuj','Zamknij','Deklaracja dostępności'],
'kk':['Негізгі мазмұнға өту','Lupo Player қолданбасындағы арналар тізімінің экраны','Lupo Player қолданбасындағы баптаулар экраны','Қолжетімділік','Қолжетімділік құралдары','Мәтінді үлкейту','Мәтінді кішірейту','Жоғары контраст','Сұр реңктер','Сілтемелерді асты сызу','Оқуға ыңғайлы қаріп','Қалпына келтіру','Жабу','Қолжетімділік туралы мәлімдеме'],
'uz':['Asosiy mazmunga oʻtish','Lupo Player ilovasidagi kanallar roʻyxati ekrani','Lupo Player ilovasidagi sozlamalar ekrani','Qulaylik','Qulaylik vositalari','Matnni kattalashtirish','Matnni kichraytirish','Yuqori kontrast','Kulrang tuslar','Havolalarni tagiga chizish','Oʻqish uchun qulay shrift','Asliga qaytarish','Yopish','Qulaylik toʻgʻrisida bayonot'],
'fr':['Aller au contenu principal','Écran de la liste des chaînes dans l’application Lupo Player','Écran des réglages dans l’application Lupo Player','Accessibilité','Outils d’accessibilité','Texte plus grand','Texte plus petit','Contraste élevé','Niveaux de gris','Souligner les liens','Police lisible','Réinitialiser','Fermer','Déclaration d’accessibilité'],
'it':['Vai al contenuto principale','Schermata dell’elenco canali nell’app Lupo Player','Schermata delle impostazioni nell’app Lupo Player','Accessibilità','Strumenti di accessibilità','Testo più grande','Testo più piccolo','Contrasto elevato','Scala di grigi','Sottolinea i link','Carattere leggibile','Ripristina','Chiudi','Dichiarazione di accessibilità'],
'ja':['メインコンテンツへスキップ','Lupo Playerアプリのチャンネル一覧画面','Lupo Playerアプリの設定画面','アクセシビリティ','アクセシビリティ ツール','文字を大きく','文字を小さく','ハイコントラスト','グレースケール','リンクに下線','読みやすいフォント','リセット','閉じる','アクセシビリティに関する声明'],
'ko':['본문으로 건너뛰기','Lupo Player 앱의 채널 목록 화면','Lupo Player 앱의 설정 화면','접근성','접근성 도구','글자 크게','글자 작게','고대비','회색조','링크 밑줄','읽기 쉬운 글꼴','초기화','닫기','접근성 선언문'],
'zh':['跳到主要内容','Lupo Player 应用的频道列表界面','Lupo Player 应用的设置界面','无障碍','无障碍工具','放大文字','缩小文字','高对比度','灰度','链接加下划线','易读字体','重置','关闭','无障碍声明'],
'ar':['انتقل إلى المحتوى الرئيسي','شاشة قائمة القنوات في تطبيق Lupo Player','شاشة الإعدادات في تطبيق Lupo Player','إمكانية الوصول','أدوات إمكانية الوصول','تكبير النص','تصغير النص','تباين عالٍ','تدرّج رمادي','تسطير الروابط','خط مقروء','إعادة ضبط','إغلاق','بيان إمكانية الوصول'],
'he':['דילוג לתוכן הראשי','מסך רשימת הערוצים באפליקציית Lupo Player','מסך ההגדרות באפליקציית Lupo Player','נגישות','כלי נגישות','הגדלת טקסט','הקטנת טקסט','ניגודיות גבוהה','גווני אפור','הדגשת קישורים בקו תחתון','גופן קריא','איפוס','סגירה','הצהרת נגישות'],
}
ST={
'en':{'t':'Accessibility statement','items':[
['Our commitment','Lupo Player is committed to making this website accessible to people with disabilities and to giving everyone an equal opportunity to use it.'],
['Standard','The site was built to follow the requirements of Israeli Standard 5568 (based on WCAG 2.0, level AA) and the Equal Rights for Persons with Disabilities (Service Accessibility Adjustments) Regulations, 2013. It has not yet been reviewed by an external accessibility consultant.'],
['Adjustments made','Full keyboard operation, including the language menu and the questions; a skip link and a clear page structure for screen readers; a text alternative for every image; sufficient colour contrast; visible keyboard focus; text that scales with browser zoom; correct language and reading direction for every language, including right-to-left; and an accessibility toolbar (text size, high contrast, grayscale, underlined links, readable font).'],
['Known limitations','The screenshots show the app in Russian. The Privacy Policy opens on another website (GitHub) that we do not control.'],
['Contact','If you find an accessibility problem or need the information in another form, write to support@lupoplayer.com and we will reply as soon as possible.'],
['Date','This statement was published on 11 December 2026.']]},
'ru':{'t':'Декларация о доступности','items':[
['Наше обязательство','Lupo Player стремится сделать этот сайт доступным для людей с ограниченными возможностями и дать каждому равную возможность им пользоваться.'],
['Стандарт','Сайт сделан в соответствии с требованиями израильского стандарта 5568 (на основе WCAG 2.0, уровень AA) и Положения о равных правах людей с ограниченными возможностями (адаптация доступности услуг), 2013. Внешний консультант по доступности его пока не проверял.'],
['Что сделано','Полное управление с клавиатуры, включая меню языков и вопросы; ссылка для пропуска к основному содержимому и понятная структура страницы для программ чтения с экрана; текстовое описание каждой картинки; достаточная контрастность; видимый фокус клавиатуры; текст, который увеличивается вместе с масштабом браузера; правильный язык и направление чтения для каждого языка, включая письмо справа налево; панель специальных возможностей (размер текста, высокая контрастность, оттенки серого, подчёркнутые ссылки, читаемый шрифт).'],
['Известные ограничения','На картинках приложение показано на русском языке. Политика конфиденциальности открывается на другом сайте (GitHub), который мы не контролируем.'],
['Связь','Если вы нашли проблему с доступностью или вам нужна информация в другой форме, напишите на support@lupoplayer.com, и мы ответим как можно скорее.'],
['Дата','Декларация опубликована 11 декабря 2026 года.']]},
'he':{'t':'הצהרת נגישות','items':[
['המחויבות שלנו','Lupo Player מחויב להנגיש את האתר לאנשים עם מוגבלויות ולאפשר לכולם הזדמנות שווה להשתמש בו.'],
['התקן','האתר נבנה בהתאם לדרישות התקן הישראלי ת"י 5568 (המבוסס על WCAG 2.0, רמה AA) ולתקנות שוויון זכויות לאנשים עם מוגבלות (התאמות נגישות לשירות), התשע"ג-2013. האתר טרם נבדק על ידי יועץ נגישות חיצוני.'],
['התאמות שבוצעו','תפעול מלא באמצעות מקלדת, כולל תפריט השפות והשאלות; קישור דילוג לתוכן הראשי ומבנה עמוד ברור לקוראי מסך; חלופה טקסטואלית לכל תמונה; ניגודיות צבעים מספקת; סימון מיקוד מקלדת גלוי; טקסט שמשתנה בגודלו עם הגדלת הדפדפן; שפה וכיוון קריאה נכונים לכל שפה, כולל כתיבה מימין לשמאל; וסרגל נגישות (גודל טקסט, ניגודיות גבוהה, גווני אפור, קישורים עם קו תחתון, גופן קריא).'],
['מגבלות ידועות','צילומי המסך מציגים את האפליקציה ברוסית. מדיניות הפרטיות נפתחת באתר אחר (GitHub) שאינו בשליטתנו.'],
['יצירת קשר','אם נתקלתם בבעיית נגישות או שאתם זקוקים למידע בדרך אחרת, כתבו לנו לכתובת support@lupoplayer.com ונשיב בהקדם האפשרי.'],
['תאריך','הצהרה זו פורסמה ב-11 בדצמבר 2026.']]},
}

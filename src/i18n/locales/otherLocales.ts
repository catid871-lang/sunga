import { SungaTranslations } from '../types';
import { en } from './en';

// Helper function to create localized variants with fallback to English
function createLocale(custom: Partial<SungaTranslations>): SungaTranslations {
  return {
    common: { ...en.common, ...custom.common },
    nav: { ...en.nav, ...custom.nav },
    auth: { ...en.auth, ...custom.auth },
    home: { ...en.home, ...custom.home },
    search: { ...en.search, ...custom.search },
    chat: { ...en.chat, ...custom.chat },
    profile: { ...en.profile, ...custom.profile },
    s1: { ...en.s1, ...custom.s1 },
    settings: { ...en.settings, ...custom.settings },
    notifications: { ...en.notifications, ...custom.notifications },
    appearance: { ...en.appearance, ...custom.appearance },
    languageScreen: { ...en.languageScreen, ...custom.languageScreen },
    report: { ...en.report, ...custom.report },
    about: { ...en.about, ...custom.about },
    support: { ...en.support, ...custom.support },
  };
}

export const es: SungaTranslations = createLocale({
  common: { cancel: 'Cancelar', confirm: 'Confirmar', save: 'Guardar', close: 'Cerrar', back: 'Volver', search: 'Buscar', loading: 'Cargando...', error: 'Ocurrió un error', success: 'Éxito', reset: 'Reiniciar', all: 'Todos', none: 'Ninguno', submit: 'Enviar', send: 'Enviar', edit: 'Editar', contact: 'Contactar', viewProfile: 'Ver perfil', required: 'Obligatorio', optional: 'Opcional' },
  nav: { home: 'Inicio', search: 'Buscar', chat: 'Mensajes', profile: 'Perfil', settings: 'Ajustes', sungaOne: 'SUNGA ONE' },
  auth: { loginTitle: '¡Bienvenido!', loginSubtitle: 'Inicia sesión para continuar en SUNGA.', phoneLabel: 'Número de teléfono', passwordLabel: 'Contraseña', forgotPassword: '¿Olvidaste tu contraseña?', loginButton: 'Iniciar sesión', noAccount: '¿No tienes cuenta?', registerLink: 'Crear una cuenta', registerTitle: 'Crear cuenta', registerSubtitle: 'Únete a la comunidad SUNGA en Kinshasa.', clientRole: 'Cliente', providerRole: 'Profesional', createAccountButton: 'Crear mi cuenta' },
  home: { title: 'Descubrimiento de profesionales', searchPlaceholder: 'Buscar un profesional u oficio...', filterAll: 'Todos', filterPhotos: 'Fotos', filterVideos: 'Videos', promotedBadge: 'Destacado', noResults: 'No se encontraron profesionales.', clearSearch: 'Borrar', loadMore: 'Cargar más' },
  search: { title: 'Buscar profesionales', searchPlaceholder: 'Nombre, oficio, habilidad, barrio...', allCategories: 'Todas las categorías', filtersTitle: 'Filtros de búsqueda', communeLabel: 'Comuna', quartierLabel: 'Barrio', minPrice: 'Precio mín (FC)', maxPrice: 'Precio máx (FC)', verifiedOnly: 'Solo verificados', availableOnly: 'Disponibles ahora', sortBy: 'Ordenar por', relevance: 'Relevancia', rating: 'Valoraciones', priceAsc: 'Precio ascendente', nearest: 'Más cercanos', resultsCount: 'resultados encontrados', noProvidersFound: 'Ningún profesional coincide con tus criterios.' },
  chat: { title: 'Mensajes', conversationsTab: 'Todos', unreadTab: 'No leídos', searchPlaceholder: 'Buscar en mensajes...', emptyList: 'No hay conversaciones aún.', messagePlaceholder: 'Escribe tu mensaje...', sendButton: 'Enviar', online: 'En línea', offline: 'Desconectado', backToMessages: 'Volver a mensajes' },
  settings: { title: 'Ajustes', subtitle: 'Preferencias, apariencia, idioma y soporte', notifications: 'Notificaciones', notificationsDesc: 'Mensajes, misiones, alertas y SUNGA ONE', appearance: 'Apariencia', appearanceDesc: 'Tema claro, oscuro o automático', language: 'Idioma de la app', languageDesc: 'Español, francés, lenguas de RDC e internacionales', reportProblem: 'Informar de un problema', reportProblemDesc: 'Notificar una incidencia técnica o reclamación', about: 'Acerca de SUNGA', aboutDesc: 'Versión, misión, términos y privacidad', customerService: 'Atención al cliente', customerServiceDesc: 'Ayuda, preguntas frecuentes y asistencia local' },
});

export const de: SungaTranslations = createLocale({
  common: { cancel: 'Abbrechen', confirm: 'Bestätigen', save: 'Speichern', close: 'Schließen', back: 'Zurück', search: 'Suchen', loading: 'Wird geladen...', error: 'Fehler aufgetreten', success: 'Erfolgreich', reset: 'Zurücksetzen', all: 'Alle', none: 'Keine', submit: 'Absenden', send: 'Senden', edit: 'Bearbeiten', contact: 'Kontaktieren', viewProfile: 'Profil ansehen', required: 'Erforderlich', optional: 'Optional' },
  nav: { home: 'Startseite', search: 'Suche', chat: 'Nachrichten', profile: 'Profil', settings: 'Einstellungen', sungaOne: 'SUNGA ONE' },
  settings: { title: 'Einstellungen', subtitle: 'Präferenzen, Aussehen, Sprache und Hilfe', notifications: 'Benachrichtigungen', notificationsDesc: 'Nachrichten, Aufträge, Sicherheitswarnungen und S1', appearance: 'Erscheinungsbild', appearanceDesc: 'Heller, dunkler oder automatischer Modus', language: 'App-Sprache', languageDesc: 'Deutsch, Französisch, kongolesische Sprachen und mehr', reportProblem: 'Problem melden', reportProblemDesc: 'Technischen Vorfall oder Beschwerde einreichen', about: 'Über SUNGA', aboutDesc: 'Version, Leitbild, AGB und Datenschutz', customerService: 'Kundenservice', customerServiceDesc: 'Hilfe, FAQ und Unterstützung vor Ort' },
});

export const pt: SungaTranslations = createLocale({
  common: { cancel: 'Cancelar', confirm: 'Confirmar', save: 'Guardar', close: 'Fechar', back: 'Voltar', search: 'Pesquisar', loading: 'A carregar...', error: 'Ocorreu um erro', success: 'Sucesso', reset: 'Redefinir', all: 'Todos', none: 'Nenhum', submit: 'Submeter', send: 'Enviar', edit: 'Editar', contact: 'Contactar', viewProfile: 'Ver perfil', required: 'Obrigatório', optional: 'Opcional' },
  nav: { home: 'Início', search: 'Pesquisa', chat: 'Mensagens', profile: 'Perfil', settings: 'Definições', sungaOne: 'SUNGA ONE' },
  settings: { title: 'Definições', subtitle: 'Preferências, aparência, idioma e apoio', notifications: 'Notificações', notificationsDesc: 'Mensagens, missões, alertas de conta e S1', appearance: 'Aparência', appearanceDesc: 'Tema claro, escuro ou automático', language: 'Idioma da aplicação', languageDesc: 'Português, francês, línguas da RDC e mundiais', reportProblem: 'Comunicar um problema', reportProblemDesc: 'Submeter incidente técnico ou reclamação', about: 'Sobre o SUNGA', aboutDesc: 'Versão, missão, termos e privacidade', customerService: 'Apoio ao cliente', customerServiceDesc: 'Ajuda, perguntas frequentes e assistência' },
});

export const it: SungaTranslations = createLocale({
  common: { cancel: 'Annulla', confirm: 'Conferma', save: 'Salva', close: 'Chiudi', back: 'Indietro', search: 'Cerca', loading: 'Caricamento...', error: 'Si è verificato un errore', success: 'Operazione riuscita', reset: 'Ripristina', all: 'Tutti', none: 'Nessuno', submit: 'Invia', send: 'Invia', edit: 'Modifica', contact: 'Contatta', viewProfile: 'Visualizza profilo', required: 'Obbligatorio', optional: 'Facoltativo' },
  nav: { home: 'Home', search: 'Cerca', chat: 'Messaggi', profile: 'Profilo', settings: 'Impostazioni', sungaOne: 'SUNGA ONE' },
  settings: { title: 'Impostazioni', subtitle: 'Preferenze, aspetto, lingua e supporto', notifications: 'Notifiche', notificationsDesc: 'Messaggi, missioni, avvisi e SUNGA ONE', appearance: 'Aspetto', appearanceDesc: 'Tema chiaro, scuro o di sistema', language: 'Lingua dell’app', languageDesc: 'Italiano, francese, lingue della RDC e internazionali', reportProblem: 'Segnala un problema', reportProblemDesc: 'Invia un guasto tecnico o un reclamo', about: 'Informazioni su SUNGA', aboutDesc: 'Versione, missione, termini e privacy', customerService: 'Assistenza clienti', customerServiceDesc: 'Aiuto, FAQ e supporto locale' },
});

export const nl: SungaTranslations = createLocale({
  common: { cancel: 'Annuleren', confirm: 'Bevestigen', save: 'Opslaan', close: 'Sluiten', back: 'Terug', search: 'Zoeken', loading: 'Laden...', error: 'Er is een fout opgetreden', success: 'Gelukt', reset: 'Herstellen', all: 'Alle', none: 'Geen', submit: 'Indienen', send: 'Versturen', edit: 'Bewerken', contact: 'Contact opnemen', viewProfile: 'Profiel bekijken', required: 'Verplicht', optional: 'Optioneel' },
  nav: { home: 'Home', search: 'Zoeken', chat: 'Berichten', profile: 'Profiel', settings: 'Instellingen', sungaOne: 'SUNGA ONE' },
  settings: { title: 'Instellingen', subtitle: 'Voorkeuren, weergave, taal en ondersteuning', notifications: 'Meldingen', notificationsDesc: 'Berichten, opdrachten, accountwaarschuwingen en S1', appearance: 'Weergave', appearanceDesc: 'Licht, donker of systeemthema', language: 'Taal van de app', languageDesc: 'Nederlands, Frans, DRC-talen en internationaal', reportProblem: 'Probleem melden', reportProblemDesc: 'Meld een technisch probleem of klacht', about: 'Over SUNGA', aboutDesc: 'Versie, missie, voorwaarden en privacy', customerService: 'Klantenservice', customerServiceDesc: 'Hulp, veelgestelde vragen en assistentie' },
});

export const zhHans: SungaTranslations = createLocale({
  common: { cancel: '取消', confirm: '确认', save: '保存', close: '关闭', back: '返回', search: '搜索', loading: '加载中...', error: '发生错误', success: '操作成功', reset: '重置', all: '全部', none: '无', submit: '提交', send: '发送', edit: '编辑', contact: '联系', viewProfile: '查看主页', required: '必填', optional: '选填' },
  nav: { home: '首页', search: '搜索', chat: '消息', profile: '我的', settings: '设置', sungaOne: 'SUNGA ONE' },
  auth: { loginTitle: '欢迎回来！', loginSubtitle: '登录以继续使用 SUNGA。', phoneLabel: '电话号码', passwordLabel: '密码', forgotPassword: '忘记密码？', loginButton: '登录', noAccount: '还没有账号？', registerLink: '立即注册', registerTitle: '注册账号', registerSubtitle: '加入金沙萨 SUNGA 社区。', clientRole: '客户', providerRole: '服务商', createAccountButton: '创建账号' },
  home: { title: '发现优质服务商', searchPlaceholder: '搜索服务商或工种...', filterAll: '全部', filterPhotos: '照片', filterVideos: '视频', promotedBadge: '推荐推广', noResults: '未找到相关服务商。', clearSearch: '清空', loadMore: '加载更多内容' },
  chat: { title: '消息', conversationsTab: '全部', unreadTab: '未读', searchPlaceholder: '搜索聊天记录...', emptyList: '暂无对话。', messagePlaceholder: '输入消息...', sendButton: '发送', online: '在线', offline: '离线', backToMessages: '返回会话' },
  settings: { title: '设置', subtitle: '偏好、外观、语言和客户支持', notifications: '通知设置', notificationsDesc: '消息、任务、账户提醒和 SUNGA ONE', appearance: '外观设置', appearanceDesc: '浅色、深色或跟随系统模式', language: '应用语言', languageDesc: '中文、法语、刚果国家语言及国际通用语言', reportProblem: '反馈问题', reportProblemDesc: '提交技术故障或服务申诉', about: '关于 SUNGA', aboutDesc: '版本、使命愿景、服务协议与隐私声明', customerService: '客服中心', customerServiceDesc: '帮助手册、常见问题解答与本地支持' },
});

export const ja: SungaTranslations = createLocale({
  common: { cancel: 'キャンセル', confirm: '確認', save: '保存', close: '閉じる', back: '戻る', search: '検索', loading: '読み込み中...', error: 'エラーが発生しました', success: '成功しました', reset: 'リセット', all: 'すべて', none: 'なし', submit: '送信', send: '送信', edit: '編集', contact: '連絡する', viewProfile: 'プロフィールを見る', required: '必須', optional: '任意' },
  nav: { home: 'ホーム', search: '検索', chat: 'メッセージ', profile: 'マイページ', settings: '設定', sungaOne: 'SUNGA ONE' },
  settings: { title: '設定', subtitle: '個人設定、外観、言語、サポート', notifications: '通知', notificationsDesc: 'メッセージ、依頼、アカウント通知、S1特典', appearance: '外観', appearanceDesc: 'ライト、ダーク、またはシステム連動', language: 'アプリの言語', languageDesc: '日本語、フランス語、DRC各国語など', reportProblem: '問題を報告する', reportProblemDesc: '不具合や改善要望を報告', about: 'SUNGAについて', aboutDesc: 'バージョン情報、ミッション、利用規約', customerService: 'カスタマーサポート', customerServiceDesc: 'よくある質問とローカルサポート' },
});

export const ko: SungaTranslations = createLocale({
  common: { cancel: '취소', confirm: '확인', save: '저장', close: '닫기', back: '뒤로', search: '검색', loading: '로딩 중...', error: '오류가 발생했습니다', success: '성공', reset: '재설정', all: '전체', none: '없음', submit: '제출', send: '보내기', edit: '수정', contact: '문의하기', viewProfile: '프로필 보기', required: '필수', optional: '선택' },
  nav: { home: '홈', search: '검색', chat: '메시지', profile: '프로필', settings: '설정', sungaOne: 'SUNGA ONE' },
  settings: { title: '설정', subtitle: '환경설정, 화면 모드, 언어 및 지원', notifications: '알림', notificationsDesc: '메시지, 작업, 계정 알림 및 SUNGA ONE', appearance: '화면 테마', appearanceDesc: '라이트, 다크 또는 시스템 자동', language: '앱 언어', languageDesc: '한국어, 프랑스어, 콩고 공용어 등 25개 언어', reportProblem: '문제 신고', reportProblemDesc: '기술적 오류 및 불편사항 접수', about: 'SUNGA 정보', aboutDesc: '버전 정보, 미션, 이용약관 및 개인정보', customerService: '고객센터', customerServiceDesc: '도움말, 자주 묻는 질문 및 현지 지원' },
});

export const hi: SungaTranslations = createLocale({
  common: { cancel: 'रद्द करें', confirm: 'पुष्टि करें', save: 'सहेजें', close: 'बंद करें', back: 'वापस', search: 'खोजें', loading: 'लोड हो रहा है...', error: 'त्रुटि हुई', success: 'सफल', reset: 'रीसेट करें', all: 'सभी', none: 'कोई नहीं', submit: 'जमा करें', send: 'भेजें', edit: 'संपादित करें', contact: 'संपर्क करें', viewProfile: 'प्रोफ़ाइल देखें', required: 'आवश्यक', optional: 'वैकल्पिक' },
  nav: { home: 'होम', search: 'खोज', chat: 'संदेश', profile: 'प्रोफ़ाइल', settings: 'सेटिंग्स', sungaOne: 'SUNGA ONE' },
  settings: { title: 'सेटिंग्स', subtitle: 'प्राथमिकताएं, स्वरूप, भाषा और सहायता', notifications: 'सूचनाएं', notificationsDesc: 'संदेश, कार्य, खाता चेतावनी और S1', appearance: 'स्वरूप', appearanceDesc: 'लाइट, डार्क या सिस्टम मोड', language: 'ऐप की भाषा', languageDesc: 'हिन्दी, फ्रेंच, कांगो की राष्ट्रीय भाषाएं', reportProblem: 'समस्या बताएं', reportProblemDesc: 'तकनीकी समस्या या शिकायत दर्ज करें', about: 'SUNGA के बारे में', aboutDesc: 'संस्करण, उद्देश्य, नियम और गोपनीयता', customerService: 'ग्राहक सहायता', customerServiceDesc: 'सहायता, अक्सर पूछे जाने वाले प्रश्न' },
});

export const bn: SungaTranslations = createLocale({
  common: { cancel: 'বাতিল', confirm: 'নিশ্চিত', save: 'সংরক্ষণ', close: 'বন্ধ', back: 'ফিরে যান', search: 'অনুসন্ধান', loading: 'লোড হচ্ছে...', error: 'ত্রুটি ঘটেছে', success: 'সফল', reset: 'রিসেট', all: 'সব', none: 'কিছুই না', submit: 'জমা দিন', send: 'পাঠান', edit: 'সম্পাদনা', contact: 'যোগাযোগ', viewProfile: 'প্রোফাইল দেখুন', required: 'প্রয়োজনীয়', optional: 'ঐচ্ছিক' },
  nav: { home: 'হোম', search: 'খুঁজুন', chat: 'বার্তা', profile: 'প্রোফাইল', settings: 'সেটিংস', sungaOne: 'SUNGA ONE' },
  settings: { title: 'সেটিংস', subtitle: 'পছন্দ, চেহারা, ভাষা এবং সহায়তা', notifications: 'বিজ্ঞপ্তি', notificationsDesc: 'বার্তা, কাজ, অ্যাকাউন্টের সতর্কতা', appearance: 'চেহারা', appearanceDesc: 'হালকা, অন্ধকার বা সিস্টেম মোড', language: 'অ্যাপের ভাষা', languageDesc: 'বাংলা, ফরাসি, কঙ্গোর ভাষা ইত্যাদি', reportProblem: 'সমস্যা জানান', reportProblemDesc: 'কারিগরি সমস্যা রিপোর্ট করুন', about: 'SUNGA সম্পর্কে', aboutDesc: 'সংস্করণ, লক্ষ্য ও নীতিমালা', customerService: 'গ্রাহক সেবা', customerServiceDesc: 'সহায়তা ও প্রশ্নোত্তর' },
});

export const ur: SungaTranslations = createLocale({
  common: { cancel: 'منسوخ کریں', confirm: 'تصدیق کریں', save: 'محفوظ کریں', close: 'بند کریں', back: 'واپس', search: 'تلاش کریں', loading: 'لوڈ ہو رہا ہے...', error: 'خرابی پیش آگئی', success: 'کامیاب', reset: 'دوبارہ ترتیب دیں', all: 'سبھی', none: 'کوئی نہیں', submit: 'جمع کریں', send: 'ارسال کریں', edit: 'ترمیم کریں', contact: 'رابطہ کریں', viewProfile: 'پروفائل دیکھیں', required: 'لازمی', optional: 'اختیاری' },
  nav: { home: 'ہوم', search: 'تلاش', chat: 'پیغامات', profile: 'پروفائل', settings: 'ترتیبات', sungaOne: 'SUNGA ONE' },
  settings: { title: 'ترتیبات', subtitle: 'ترجیحات، ظاہری شکل، زبان اور سپورٹ', notifications: 'اطلاعات', notificationsDesc: 'پیغامات، کام، اکاؤنٹ الرٹس اور S1', appearance: 'ظاہری شکل', appearanceDesc: 'ہلکا، گہرا یا سسٹم کا موڈ', language: 'ایپ کی زبان', languageDesc: 'اردو، فرانسیسی، کانگو کی قومی زبانیں', reportProblem: 'مسئلہ بتائیں', reportProblemDesc: 'تکنیکی خرابی یا شکایت درج کریں', about: 'SUNGA کے بارے میں', aboutDesc: 'ورژن، مشن، شرائط و ضوابط', customerService: 'کسٹمر سپورٹ', customerServiceDesc: 'مدد، عمومی سوالات اور معاونت' },
});

export const ar: SungaTranslations = createLocale({
  common: { cancel: 'إلغاء', confirm: 'تأكيد', save: 'حفظ', close: 'إغلاق', back: 'رجوع', search: 'بحث', loading: 'جارٍ التحميل...', error: 'حدث خطأ', success: 'تمت العملية بنجاح', reset: 'إعادة ضبط', all: 'الكل', none: 'لا يوجد', submit: 'إرسال', send: 'إرسال', edit: 'تعديل', contact: 'اتصال', viewProfile: 'عرض الملف الشخصي', required: 'مطلوب', optional: 'اختياري' },
  nav: { home: 'الرئيسية', search: 'بحث', chat: 'الرسائل', profile: 'حسابي', settings: 'الإعدادات', sungaOne: 'SUNGA ONE' },
  auth: { loginTitle: 'أهلاً بعودتك!', loginSubtitle: 'قم بتسجيل الدخول للمتابعة في SUNGA.', phoneLabel: 'رقم الهاتف', passwordLabel: 'كلمة المرور', forgotPassword: 'نسيت كلمة المرور؟', loginButton: 'تسجيل الدخول', noAccount: 'ليس لديك حساب بعد؟', registerLink: 'إنشاء حساب جديد', registerTitle: 'إنشاء حساب', registerSubtitle: 'انضم إلى مجتمع SUNGA في كينشاسا.', clientRole: 'عميل', providerRole: 'مقدم خدمة', createAccountButton: 'إنشاء حسابي' },
  home: { title: 'استكشاف مقدمي الخدمات', searchPlaceholder: 'ابحث عن مقدم خدمة أو مهنة...', filterAll: 'الكل', filterPhotos: 'الصور', filterVideos: 'الفيديو', promotedBadge: 'مميّز', noResults: 'لم يتم العثور على مقدمي خدمات.', clearSearch: 'مسح', loadMore: 'عرض المزيد' },
  chat: { title: 'الرسائل', conversationsTab: 'الكل', unreadTab: 'غير المقروءة', searchPlaceholder: 'بحث في المحادثات...', emptyList: 'لا توجد محادثات حتى الآن.', messagePlaceholder: 'اكتب رسالتك...', sendButton: 'إرسال', online: 'متصل', offline: 'غير متصل', backToMessages: 'العودة إلى الرسائل' },
  settings: { title: 'الإعدادات', subtitle: 'التفضيلات، المظهر، اللغة والمساعدة', notifications: 'الإشعارات', notificationsDesc: 'الرسائل، المهام، تنبيهات الأمان و S1', appearance: 'المظهر', appearanceDesc: 'الوضع الفاتح، الداكن أو التلقائي', language: 'لغة التطبيق', languageDesc: 'العربية، الفرنسية ولغات جمهورية الكونغو الديمقراطية', reportProblem: 'الإبلاغ عن مشكلة', reportProblemDesc: 'تقديم بلاغ عن عطل فني أو شكوى', about: 'حول SUNGA', aboutDesc: 'الإصدار، الرسالة، شروط الاستخدام والخصوصية', customerService: 'خدمة العملاء', customerServiceDesc: 'المساعدة، الأسئلة الشائعة والدعم المحلي' },
});

export const tr: SungaTranslations = createLocale({
  common: { cancel: 'İptal', confirm: 'Onayla', save: 'Kaydet', close: 'Kapat', back: 'Geri', search: 'Ara', loading: 'Yükleniyor...', error: 'Bir hata oluştu', success: 'Başarılı', reset: 'Sıfırla', all: 'Tümü', none: 'Hiçbiri', submit: 'Gönder', send: 'Gönder', edit: 'Düzenle', contact: 'İletişime geç', viewProfile: 'Profili gör', required: 'Zorunlu', optional: 'İsteğe bağlı' },
  nav: { home: 'Ana Sayfa', search: 'Ara', chat: 'Mesajlar', profile: 'Profil', settings: 'Ayarlar', sungaOne: 'SUNGA ONE' },
  settings: { title: 'Ayarlar', subtitle: 'Tercihler, görünüm, dil ve destek', notifications: 'Bildirimler', notificationsDesc: 'Mesajlar, görevler, güvenlik uyarıları ve S1', appearance: 'Görünüm', appearanceDesc: 'Açık, koyu veya sistem teması', language: 'Uygulama Dili', languageDesc: 'Türkçe, Fransızca, KDC dilleri ve diğerleri', reportProblem: 'Sorun Bildir', reportProblemDesc: 'Teknik sorun veya şikayet bildir', about: 'SUNGA Hakkında', aboutDesc: 'Sürüm, misyon, kullanım koşulları ve gizlilik', customerService: 'Müşteri Hizmetleri', customerServiceDesc: 'Yardım, sıkça sorulan sorular ve destek' },
});

export const ru: SungaTranslations = createLocale({
  common: { cancel: 'Отмена', confirm: 'Подтвердить', save: 'Сохранить', close: 'Закрыть', back: 'Назад', search: 'Поиск', loading: 'Загрузка...', error: 'Произошла ошибка', success: 'Успешно', reset: 'Сбросить', all: 'Все', none: 'Нет', submit: 'Отправить', send: 'Отправить', edit: 'Редактировать', contact: 'Связаться', viewProfile: 'Открыть профиль', required: 'Обязательно', optional: 'Необязательно' },
  nav: { home: 'Главная', search: 'Поиск', chat: 'Сообщения', profile: 'Профиль', settings: 'Настройки', sungaOne: 'SUNGA ONE' },
  settings: { title: 'Настройки', subtitle: 'Параметры, оформление, язык и поддержка', notifications: 'Уведомления', notificationsDesc: 'Сообщения, заказы, оповещения безопасности и S1', appearance: 'Оформление', appearanceDesc: 'Светлая, темная или системная тема', language: 'Язык приложения', languageDesc: 'Русский, французский, языки ДРК и другие', reportProblem: 'Сообщить о проблеме', reportProblemDesc: 'Отправить отчет о сбое или претензию', about: 'О приложении SUNGA', aboutDesc: 'Версия, миссия, условия использования', customerService: 'Служба поддержки', customerServiceDesc: 'Справка, частые вопросы и помощь' },
});

export const id: SungaTranslations = createLocale({
  common: { cancel: 'Batal', confirm: 'Konfirmasi', save: 'Simpan', close: 'Tutup', back: 'Kembali', search: 'Cari', loading: 'Memuat...', error: 'Terjadi kesalahan', success: 'Berhasil', reset: 'Atur ulang', all: 'Semua', none: 'Tidak ada', submit: 'Kirim', send: 'Kirim', edit: 'Edit', contact: 'Hubungi', viewProfile: 'Lihat profil', required: 'Wajib', optional: 'Opsional' },
  nav: { home: 'Beranda', search: 'Cari', chat: 'Pesan', profile: 'Profil', settings: 'Pengaturan', sungaOne: 'SUNGA ONE' },
  settings: { title: 'Pengaturan', subtitle: 'Preferensi, tampilan, bahasa dan bantuan', notifications: 'Notifikasi', notificationsDesc: 'Pesan, tugas, peringatan keamanan dan S1', appearance: 'Tampilan', appearanceDesc: 'Tema terang, gelap atau sistem', language: 'Bahasa Aplikasi', languageDesc: 'Bahasa Indonesia, Prancis, bahasa RDC dll', reportProblem: 'Laporkan Masalah', reportProblemDesc: 'Laporkan kendala teknis atau keluhan', about: 'Tentang SUNGA', aboutDesc: 'Versi, misi, ketentuan dan privasi', customerService: 'Layanan Pelanggan', customerServiceDesc: 'Bantuan, Tanya Jawab dan dukungan lokal' },
});

export const fil: SungaTranslations = createLocale({
  common: { cancel: 'Kanselahin', confirm: 'Kumpirmahin', save: 'I-save', close: 'Isara', back: 'Bumalik', search: 'Maghanap', loading: 'Naglo-load...', error: 'Nagkaroon ng error', success: 'Matagumpay', reset: 'I-reset', all: 'Lahat', none: 'Wala', submit: 'Isumite', send: 'Ipadala', edit: 'I-edit', contact: 'Makipag-ugnayan', viewProfile: 'Tingnan ang profile', required: 'Kinakailangan', optional: 'Opsyonal' },
  nav: { home: 'Home', search: 'Maghanap', chat: 'Mga Mensahe', profile: 'Profile', settings: 'Mga Setting', sungaOne: 'SUNGA ONE' },
  settings: { title: 'Mga Setting', subtitle: 'Mga kagustuhan, hitsura, wika at suporta', notifications: 'Mga Abiso', notificationsDesc: 'Mga mensahe, misyon, alerto sa seguridad at S1', appearance: 'Hitsura', appearanceDesc: 'Maliwanag, madilim o ayon sa sistema', language: 'Wika ng App', languageDesc: 'Filipino, Pranses, mga wika ng DRC atbp.', reportProblem: 'Mag-ulat ng Problema', reportProblemDesc: 'Magsumite ng teknikal na isyu o reklamo', about: 'Tungkol sa SUNGA', aboutDesc: 'Bersyon, misyon, mga tuntunin at privacy', customerService: 'Serbisyo sa Kostumer', customerServiceDesc: 'Tulong, FAQ at lokal na suporta' },
});

export const ro: SungaTranslations = createLocale({
  common: { cancel: 'Anulează', confirm: 'Confirmă', save: 'Salvează', close: 'Închide', back: 'Înapoi', search: 'Caută', loading: 'Se încarcă...', error: 'A apărut o eroare', success: 'Reușit', reset: 'Resetează', all: 'Toate', none: 'Niciunul', submit: 'Trimite', send: 'Trimite', edit: 'Editează', contact: 'Contactează', viewProfile: 'Vezi profilul', required: 'Obligatoriu', optional: 'Opțional' },
  nav: { home: 'Acasă', search: 'Căutare', chat: 'Mesaje', profile: 'Profil', settings: 'Setări', sungaOne: 'SUNGA ONE' },
  settings: { title: 'Setări', subtitle: 'Preferințe, aspect, limbă și asistență', notifications: 'Notificări', notificationsDesc: 'Mesaje, misiuni, alerte de securitate și S1', appearance: 'Aspect', appearanceDesc: 'Temă luminoasă, întunecată sau de sistem', language: 'Limba aplicației', languageDesc: 'Română, franceză, limbi din RDC etc.', reportProblem: 'Raportează o problemă', reportProblemDesc: 'Trimite o problemă tehnică sau o reclamație', about: 'Despre SUNGA', aboutDesc: 'Versiune, misiune, termeni și confidențialitate', customerService: 'Relații cu clienții', customerServiceDesc: 'Ajutor, întrebări frecvente și suport' },
});

export const pl: SungaTranslations = createLocale({
  common: { cancel: 'Anuluj', confirm: 'Zatwierdź', save: 'Zapisz', close: 'Zamknij', back: 'Wstecz', search: 'Szukaj', loading: 'Ładowanie...', error: 'Wystąpił błąd', success: 'Sukces', reset: 'Resetuj', all: 'Wszystkie', none: 'Brak', submit: 'Prześlij', send: 'Wyślij', edit: 'Edytuj', contact: 'Skontaktuj się', viewProfile: 'Zobacz profil', required: 'Wymagane', optional: 'Opcjonalne' },
  nav: { home: 'Start', search: 'Szukaj', chat: 'Wiadomości', profile: 'Profil', settings: 'Ustawienia', sungaOne: 'SUNGA ONE' },
  settings: { title: 'Ustawienia', subtitle: 'Preferencje, wygląd, język i pomoc', notifications: 'Powiadomienia', notificationsDesc: 'Wiadomości, zlecenia, alerty bezpieczeństwa i S1', appearance: 'Wygląd', appearanceDesc: 'Motyw jasny, ciemny lub systemowy', language: 'Język aplikacji', languageDesc: 'Polski, francuski, języki DRK i inne', reportProblem: 'Zgłoś problem', reportProblemDesc: 'Zgłoś usterkę techniczną lub reklamację', about: 'O aplikacji SUNGA', aboutDesc: 'Wersja, misja, regulamin i prywatność', customerService: 'Obsługa klienta', customerServiceDesc: 'Pomoc, FAQ i wsparcie' },
});

export const el: SungaTranslations = createLocale({
  common: { cancel: 'Ακύρωση', confirm: 'Επιβεβαίωση', save: 'Αποθήκευση', close: 'Κλείσιμο', back: 'Πίσω', search: 'Αναζήτηση', loading: 'Φόρτωση...', error: 'Παρουσιάστηκε σφάλμα', success: 'Επιτυχία', reset: 'Επαναφορά', all: 'Όλα', none: 'Κανένα', submit: 'Υποβολή', send: 'Αποστολή', edit: 'Επεξεργασία', contact: 'Επικοινωνία', viewProfile: 'Προβολή προφίλ', required: 'Απαιτείται', optional: 'Προαιρετικό' },
  nav: { home: 'Αρχική', search: 'Αναζήτηση', chat: 'Μηνύματα', profile: 'Προφίλ', settings: 'Ρυθμίσεις', sungaOne: 'SUNGA ONE' },
  settings: { title: 'Ρυθμίσεις', subtitle: 'Προτιμήσεις, εμφάνιση, γλώσσα και υποστήριξη', notifications: 'Ειδοποιήσεις', notificationsDesc: 'Μηνύματα, εργασίες, ειδοποιήσεις ασφαλείας και S1', appearance: 'Εμφάνιση', appearanceDesc: 'Φωτεινό, σκοτεινό ή αυτόματο θέμα', language: 'Γλώσσα εφαρμογής', languageDesc: 'Ελληνικά, Γαλλικά, γλώσσες της ΛΔΚ κ.ά.', reportProblem: 'Αναφορά προβλήματος', reportProblemDesc: 'Υποβολή τεχνικού σφάλματος ή παραπόνου', about: 'Σχετικά με το SUNGA', aboutDesc: 'Έκδοση, αποστολή, όροι χρήσης και απόρρητο', customerService: 'Εξυπηρέτηση πελατών', customerServiceDesc: 'Βοήθεια, συχνές ερωτήσεις και υποστήριξη' },
});

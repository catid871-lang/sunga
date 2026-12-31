import { RegistrationLanguageCode } from '../utils/authValidation';
import { normalizeLanguageCode } from './languages';
import { REGISTER_FLOW_INTL_19 } from './locales/registerAll25';

export interface RegisterFlowCopy {
  stepIndicator: (step: number, total: number) => string;
  backLabel: string;
  continueLabel: string;
  loginPrompt: string;
  loginAction: string;
  languageTitle: string;
  languageSubtitle: string;
  accountTypeTitle: string;
  accountTypeSubtitle: string;
  clientCardTitle: string;
  clientCardDesc: string;
  clientBenefits: readonly string[];
  providerCardTitle: string;
  providerCardDesc: string;
  providerBenefits: readonly string[];
  clientFormTitle: string;
  clientFormSubtitle: string;
  clientSubmitLabel: string;
  providerFormTitle: string;
  providerFormSubtitle: string;
  providerSubmitLabel: string;
  providerVerificationReassurance: string;
  verifyEmailTitle: string;
  verifyEmailSubtitle: string;
  resendEmailButton: string;
  editEmailButton: string;
  callbackLoadingTitle: string;
  callbackLoadingSubtitle: string;
  callbackExpiredTitle: string;
  otpTitle: string;
  otpSubtitle: string;
  otpVerifyButton: string;
  otpResendButton: string;
  otpEditEmailButton: string;
  finalizingTitle: string;
  finalizingSubtitle: string;
  retryFinalizationButton: string;
  continueWithoutPhotoButton: string;
}

const FR_COPY: RegisterFlowCopy = {
  stepIndicator: (step, total) => `Étape ${step} sur ${total}`,
  backLabel: 'Retour',
  continueLabel: 'Continuer',
  loginPrompt: 'Vous avez déjà un compte ?',
  loginAction: 'Se connecter',
  languageTitle: 'Dans quelle langue souhaitez-vous utiliser SUNGA ?',
  languageSubtitle:
    'Choisissez votre langue pour profiter d’une expérience adaptée à vos préférences.',
  accountTypeTitle: 'Comment souhaitez-vous utiliser SUNGA ?',
  accountTypeSubtitle:
    'Choisissez le type de compte qui correspond à votre besoin.',
  clientCardTitle: 'Je cherche un prestataire',
  clientCardDesc:
    'Trouvez facilement des professionnels fiables près de chez vous, échangez avec eux et demandez leurs services.',
  clientBenefits: [
    'Rechercher des professionnels.',
    'Découvrir leurs services.',
    'Consulter leurs profils.',
    'Discuter directement avec eux.',
    'Demander des prestations.',
  ],
  providerCardTitle: 'Je propose mes services',
  providerCardDesc:
    'Présentez votre activité, trouvez de nouveaux clients et développez votre clientèle grâce à SUNGA.',
  providerBenefits: [
    'Créer son profil professionnel.',
    'Présenter ses compétences.',
    'Publier ses services.',
    'Recevoir des demandes de prestations.',
    'Échanger avec les clients.',
  ],
  clientFormTitle: 'Créons votre compte client',
  clientFormSubtitle: 'Quelques informations suffisent pour commencer.',
  clientSubmitLabel: 'Créer mon compte',
  providerFormTitle: 'Créons votre profil professionnel',
  providerFormSubtitle:
    'Présentez votre activité pour permettre aux clients de vous trouver.',
  providerSubmitLabel: 'Créer mon compte prestataire',
  providerVerificationReassurance:
    'Aucune pièce d’identité ou certification n’est demandée ici. Vous pourrez compléter votre dossier de vérification ultérieurement depuis votre espace professionnel.',
  verifyEmailTitle: 'Vérifiez votre adresse e-mail',
  verifyEmailSubtitle:
    'Nous vous avons envoyé un lien de confirmation. Ouvrez votre boîte e-mail et cliquez sur le lien pour activer votre compte SUNGA.',
  resendEmailButton: "Renvoyer l'e-mail",
  editEmailButton: 'Modifier mon adresse e-mail',
  callbackLoadingTitle: 'Confirmation de votre adresse e-mail...',
  callbackLoadingSubtitle:
    'Nous vérifions votre lien de sécurité et préparons votre espace SUNGA.',
  callbackExpiredTitle: 'Lien de confirmation expiré ou invalide',
  otpTitle: 'Vérifiez votre adresse e-mail',
  otpSubtitle:
    'Nous vous avons envoyé un lien de confirmation. Ouvrez votre boîte e-mail et cliquez sur le lien pour activer votre compte SUNGA.',
  otpVerifyButton: 'Vérifier',
  otpResendButton: "Renvoyer l'e-mail",
  otpEditEmailButton: 'Modifier mon adresse e-mail',
  finalizingTitle: 'Finalisation de votre compte SUNGA',
  finalizingSubtitle:
    'Nous enregistrons votre profil sécurisé et préparons votre espace.',
  retryFinalizationButton: 'Réessayer la finalisation',
  continueWithoutPhotoButton: 'Finaliser sans photo de profil',
};

const LN_COPY: RegisterFlowCopy = {
  stepIndicator: (step, total) => `Etambe ${step} na ${total}`,
  backLabel: 'Zonga',
  continueLabel: 'Koba',
  loginPrompt: 'Ozali na konte kala ?',
  loginAction: 'Kokota',
  languageTitle: 'Na lokota nini olingi kosalela SUNGA ?',
  languageSubtitle:
    'Pona lokota na yo mpo ozwa esaleli oyo eyokani na bolingi na yo.',
  accountTypeTitle: 'Ndenge nini olingi kosalela SUNGA ?',
  accountTypeSubtitle: 'Pona lolenge ya konte oyo ekokani na posa na yo.',
  clientCardTitle: 'Nazali koluka mosali misala',
  clientCardDesc:
    'Kuta basali misala ya bosembo pene na yo, solola na bango mpe senga misala na bango.',
  clientBenefits: [
    'Koluka basali misala.',
    'Koyeba misala na bango.',
    'Kotala baprofil na bango.',
    'Kosolola na bango mbala moko.',
    'Kosenga misala.',
  ],
  providerCardTitle: 'Nazali kopesa misala na ngai',
  providerCardDesc:
    'Lakisa mosala na yo, kuta bakiliya ya sika mpe tombola mosala na yo na SUNGA.',
  providerBenefits: [
    'Kosala profil ya mosala.',
    'Kolakisa mayele na yo.',
    'Kobimisa misala na yo.',
    'Kozwa basenga ya misala.',
    'Kosolola na bakiliya.',
  ],
  clientFormTitle: 'Tósala konte na yo ya kiliya',
  clientFormSubtitle: 'Makambo moke ekoki mpo na kobanda.',
  clientSubmitLabel: 'Kosala konte na ngai',
  providerFormTitle: 'Tósala profil na yo ya mosali misala',
  providerFormSubtitle:
    'Lakisa mosala na yo mpo bakiliya bákoka kokuta yo.',
  providerSubmitLabel: 'Kosala konte ya mosali misala',
  providerVerificationReassurance:
    'Mikanda ya mboka to ya mosala esengami awa te. Okokoka kotinda yango na sima na esika na yo ya mosali misala.',
  verifyEmailTitle: 'Tala adresse e-mail na yo',
  verifyEmailSubtitle:
    'Totindeli yo lien ya kondimisa. Fungola boîte e-mail na yo mpe fina lien mpo na kopesa konte na yo ya SUNGA nzela.',
  resendEmailButton: 'Tinda lisusu e-mail',
  editEmailButton: 'Bongisa adresse e-mail na ngai',
  callbackLoadingTitle: 'Tozali kondimisa adresse e-mail na yo...',
  callbackLoadingSubtitle:
    'Tozali kotala lien na yo ya bokengi mpe kolengela esika na yo ya SUNGA.',
  callbackExpiredTitle: 'Lien ya kondimisa esili ngala to ezali malamu te',
  otpTitle: 'Tala adresse e-mail na yo',
  otpSubtitle:
    'Totindeli yo lien ya kondimisa. Fungola boîte e-mail na yo mpe fina lien mpo na kopesa konte na yo ya SUNGA nzela.',
  otpVerifyButton: 'Ndimisa',
  otpResendButton: 'Tinda lisusu e-mail',
  otpEditEmailButton: 'Bongisa adresse e-mail na ngai',
  finalizingTitle: 'Kosilisa kosala konte na yo ya SUNGA',
  finalizingSubtitle:
    'Tozali kobomba profil na yo na bokengi mpe kolengela esika na yo.',
  retryFinalizationButton: 'Meka lisusu kosilisa',
  continueWithoutPhotoButton: 'Silisa kozanga foto',
};

const EN_COPY: RegisterFlowCopy = {
  stepIndicator: (step, total) => `Step ${step} of ${total}`,
  backLabel: 'Back',
  continueLabel: 'Continue',
  loginPrompt: 'Already have an account?',
  loginAction: 'Sign in',
  languageTitle: 'Which language would you like to use SUNGA in?',
  languageSubtitle:
    'Choose your preferred language for a tailored experience.',
  accountTypeTitle: 'How would you like to use SUNGA?',
  accountTypeSubtitle: 'Choose the account type that best fits your needs.',
  clientCardTitle: 'I am looking for a provider',
  clientCardDesc:
    'Easily find reliable professionals near you, chat with them, and request their services.',
  clientBenefits: [
    'Search for professionals.',
    'Discover their services.',
    'View their profiles.',
    'Chat with them directly.',
    'Request services.',
  ],
  providerCardTitle: 'I offer my services',
  providerCardDesc:
    'Showcase your business, find new clients, and grow your clientele with SUNGA.',
  providerBenefits: [
    'Create your professional profile.',
    'Showcase your skills.',
    'Publish your services.',
    'Receive service requests.',
    'Chat with clients.',
  ],
  clientFormTitle: 'Let’s create your client account',
  clientFormSubtitle: 'A few details are all you need to get started.',
  clientSubmitLabel: 'Create my account',
  providerFormTitle: 'Let’s create your professional profile',
  providerFormSubtitle:
    'Present your activity so clients in Kinshasa can find you.',
  providerSubmitLabel: 'Create my provider account',
  providerVerificationReassurance:
    'No ID card or certification is required in this step. You can submit verification documents later from your provider space.',
  verifyEmailTitle: 'Check your email address',
  verifyEmailSubtitle:
    'We sent you a confirmation link. Open your inbox and click the link to activate your SUNGA account.',
  resendEmailButton: 'Resend email',
  editEmailButton: 'Change my email address',
  callbackLoadingTitle: 'Confirming your email address...',
  callbackLoadingSubtitle:
    'We are verifying your confirmation link and preparing your SUNGA space.',
  callbackExpiredTitle: 'Confirmation link expired or invalid',
  otpTitle: 'Check your email address',
  otpSubtitle:
    'We sent you a confirmation link. Open your inbox and click the link to activate your SUNGA account.',
  otpVerifyButton: 'Verify',
  otpResendButton: 'Resend email',
  otpEditEmailButton: 'Change my email address',
  finalizingTitle: 'Finalizing your SUNGA account',
  finalizingSubtitle:
    'Saving your secure profile and preparing your workspace.',
  retryFinalizationButton: 'Retry finalization',
  continueWithoutPhotoButton: 'Finish without profile photo',
};

const SW_COPY: RegisterFlowCopy = {
  stepIndicator: (step, total) => `Hatua ${step} kati ya ${total}`,
  backLabel: 'Rudi',
  continueLabel: 'Endelea',
  loginPrompt: 'Tayari una akaunti?',
  loginAction: 'Ingia',
  languageTitle: 'Ungependa kutumia SUNGA kwa lugha gani?',
  languageSubtitle:
    'Chagua lugha yako ili upate matumizi yanayolingana na mapendeleo yako.',
  accountTypeTitle: 'Ungependa kutumia SUNGA vipi?',
  accountTypeSubtitle: 'Chagua aina ya akaunti inayolingana na hitaji lako.',
  clientCardTitle: 'Ninatafuta mtoa huduma',
  clientCardDesc:
    'Pata wataalamu wa kuaminika karibu nawe kwa urahisi, zungumza nao na uombe huduma zao.',
  clientBenefits: [
    'Tafuta wataalamu.',
    'Gundua huduma zao.',
    'Tazama wasifu wao.',
    'Zungumza nao moja kwa moja.',
    'Omba huduma.',
  ],
  providerCardTitle: 'Ninatoa huduma zangu',
  providerCardDesc:
    'Onyesha shughuli yako, pata wateja wapya na ukuze biashara yako kupitia SUNGA.',
  providerBenefits: [
    'Unda wasifu wako wa kitaalamu.',
    'Onyesha ujuzi wako.',
    'Chapisha huduma zako.',
    'Pokea maombi ya huduma.',
    'Zungumza na wateja.',
  ],
  clientFormTitle: 'Tuunde akaunti yako ya mteja',
  clientFormSubtitle: 'Maelezo machache tu yanatosha kuanza.',
  clientSubmitLabel: 'Unda akaunti yangu',
  providerFormTitle: 'Tuunde wasifu wako wa kitaalamu',
  providerFormSubtitle:
    'Eleza shughuli yako ili wateja waweze kukupata kwa urahisi.',
  providerSubmitLabel: 'Unda akaunti yangu ya mtoa huduma',
  providerVerificationReassurance:
    'Hakuna kitambulisho au cheti kinachohitajika hapa. Unaweza kukamilisha uthibitishaji baadaye katika nafasi yako ya kitaalamu.',
  verifyEmailTitle: 'Thibitisha barua pepe yako',
  verifyEmailSubtitle:
    'Tumekutumia kiungo cha uthibitisho. Fungua barua pepe yako na ubofye kiungo hicho ili kuwasha akaunti yako ya SUNGA.',
  resendEmailButton: 'Tuma tena barua pepe',
  editEmailButton: 'Badilisha barua pepe yangu',
  callbackLoadingTitle: 'Inathibitisha barua pepe yako...',
  callbackLoadingSubtitle:
    'Tunakagua kiungo chako cha usalama na kuandaa nafasi yako ya SUNGA.',
  callbackExpiredTitle: 'Kiungo cha uthibitisho kimeisha muda au si sahihi',
  otpTitle: 'Thibitisha barua pepe yako',
  otpSubtitle:
    'Tumekutumia kiungo cha uthibitisho. Fungua barua pepe yako na ubofye kiungo hicho ili kuwasha akaunti yako ya SUNGA.',
  otpVerifyButton: 'Thibitisha',
  otpResendButton: 'Tuma tena barua pepe',
  otpEditEmailButton: 'Badilisha barua pepe yangu',
  finalizingTitle: 'Inakamilisha akaunti yako ya SUNGA',
  finalizingSubtitle:
    'Tunahifadhi wasifu wako salama na kuandaa nafasi yako.',
  retryFinalizationButton: 'Jaribu tena kukamilisha',
  continueWithoutPhotoButton: 'Kamilisha bila picha ya wasifu',
};

const KG_COPY: RegisterFlowCopy = {
  stepIndicator: (step, total) => `Ndambu ${step} mu ${total}`,
  backLabel: 'Vutuka',
  continueLabel: 'Landa',
  loginPrompt: 'Nge kele dezia na konte?',
  loginAction: 'Kota',
  languageTitle: 'Inki ndinga nge ke zola kusadila SUNGA?',
  languageSubtitle:
    'Pona ndinga na nge sambu na kusadila SUNGA na kiese yonso.',
  accountTypeTitle: 'Inki mutindu nge ke zola kusadila SUNGA?',
  accountTypeSubtitle: 'Pona mutindu ya konte yina me fwanana na mfunu na nge.',
  clientCardTitle: 'Mono ke sosa muntu ya kisalu',
  clientCardDesc:
    'Sosa bantu ya kisalu ya mbote pene-pene na nge, solola na bo mpi lomba bisalu na bo.',
  clientBenefits: [
    'Kusosa bantu ya kisalu.',
    'Kuzaba bisalu na bo.',
    'Kutala baprofil na bo.',
    'Kusolola na bo mbala mosi.',
    'Kulomba bisalu.',
  ],
  providerCardTitle: 'Mono ke pesa bisalu na mono',
  providerCardDesc:
    'Songa kisalu na nge, baka bakiliya ya mpa mpi tombola mumbongo na nge na SUNGA.',
  providerBenefits: [
    'Kusala profil ya kisalu.',
    'Kusonga mayele na nge.',
    'Kubasisa bisalu na nge.',
    'Kubaka bandombila ya bisalu.',
    'Kusolola na bakiliya.',
  ],
  clientFormTitle: 'Beto sala konte na nge ya kiliya',
  clientFormSubtitle: 'Mambu fioti mpamba me fwana sambu na kuyantika.',
  clientSubmitLabel: 'Sala konte na mono',
  providerFormTitle: 'Beto sala profil na nge ya kisalu',
  providerFormSubtitle:
    'Songa kisalu na nge sambu bakiliya kuzwa nge na pete.',
  providerSubmitLabel: 'Sala konte na mono ya kisalu',
  providerVerificationReassurance:
    'Mikanda ya mboka to ya kisalu ke lombama awa ve. Nge lenda tindila yo na nima na esika na nge ya kisalu.',
  verifyEmailTitle: 'Tala adresi e-mail na nge',
  verifyEmailSubtitle:
    'Beto me tindila nge lien ya ndimisa. Kangula e-mail na nge mpi niema lien sambu na kukangula konte na nge ya SUNGA.',
  resendEmailButton: 'Tinda diaka e-mail',
  editEmailButton: 'Soba adresi e-mail na mono',
  callbackLoadingTitle: 'Beto ke ndimisa adresi e-mail na nge...',
  callbackLoadingSubtitle:
    'Beto ke tala lien na nge ya lukengi mpi beto ke yidika esika na nge ya SUNGA.',
  callbackExpiredTitle: 'Lien ya ndimisa me mana ngala to kele ya mbi',
  otpTitle: 'Tala adresi e-mail na nge',
  otpSubtitle:
    'Beto me tindila nge lien ya ndimisa. Kangula e-mail na nge mpi niema lien sambu na kukangula konte na nge ya SUNGA.',
  otpVerifyButton: 'Ndimisa',
  otpResendButton: 'Tinda diaka e-mail',
  otpEditEmailButton: 'Soba adresi e-mail na mono',
  finalizingTitle: 'Kumanisa kusala konte na nge ya SUNGA',
  finalizingSubtitle:
    'Beto ke bumba profil na nge na lukengi mpi kuyidika esika na nge.',
  retryFinalizationButton: 'Meka diaka kumanisa',
  continueWithoutPhotoButton: 'Manisa kukonda foto ya profil',
};

const LUA_COPY: RegisterFlowCopy = {
  stepIndicator: (step, total) => `Dikasa ${step} ku ${total}`,
  backLabel: 'Pingana',
  continueLabel: 'Tungunuka',
  loginPrompt: 'Ukadi ne konte anyi?',
  loginAction: 'Buela',
  languageTitle: 'Muakulu kayi uudi musue kuenza nende mudimu mu SUNGA?',
  languageSubtitle:
    'Sungula muakulu webe bua kupeta mudimu muimpe bilondeshile disua diebe.',
  accountTypeTitle: 'Mmunyi muudi musue kuenza mudimu ne SUNGA?',
  accountTypeSubtitle: 'Sungula mushindu wa konte udi ukumbana ne dijinga diebe.',
  clientCardTitle: 'Ndi nkeba muena mudimu',
  clientCardDesc:
    'Peta bena mudimu ba kueyemena pabuipi nebe, yukila nabu ne ulombe midimu yabu.',
  clientBenefits: [
    'Kukeba bena mudimu.',
    'Kumanya midimu yabu.',
    'Kutangila baprofil babu.',
    'Kuyukila nabu musangu umue.',
    'Kulomba midimu.',
  ],
  providerCardTitle: 'Ndi mfila midimu yanyi',
  providerCardDesc:
    'Leja mudimu webe, peta basumbi bapiabipia ne ukoleshe mudimu webe ku SUNGA.',
  providerBenefits: [
    'Kuenza profil wa mudimu.',
    'Kuleja dimanya diebe.',
    'Kupatula midimu yebe.',
    'Kupeta milombelu ya midimu.',
    'Kuyukila ne basumbi.',
  ],
  clientFormTitle: 'Tuenze konte webe wa musumbi',
  clientFormSubtitle: 'Malu makese adi akumbana bua kutuadija.',
  clientSubmitLabel: 'Enza konte wanyi',
  providerFormTitle: 'Tuenze profil webe wa mudimu',
  providerFormSubtitle:
    'Leja mudimu webe bua basumbi bakupete ne diakalenga.',
  providerSubmitLabel: 'Enza konte wanyi wa mudimu',
  providerVerificationReassurance:
    'Mikanda ya ditunga anyi ya mudimu kayena ilombibua apu to. Neulonde kujadika pashishe muaba webe wa mudimu.',
  verifyEmailTitle: 'Jadika adrese webe wa e-mail',
  verifyEmailSubtitle:
    'Tudi bakutumine lien wa dijadika. Kangula boite yebe ya e-mail ne tuata pa lien bua kuakija konte webe wa SUNGA.',
  resendEmailButton: 'Tuma kabidi e-mail',
  editEmailButton: 'Shintulula e-mail wanyi',
  callbackLoadingTitle: 'Tudi tujadika adrese webe wa e-mail...',
  callbackLoadingSubtitle:
    'Tudi tukonkonona lien webe wa dikuba ne tulongolola muaba webe wa SUNGA.',
  callbackExpiredTitle: 'Lien wa dijadika mukadi mupita anyi kawena muimpe',
  otpTitle: 'Jadika adrese webe wa e-mail',
  otpSubtitle:
    'Tudi bakutumine lien wa dijadika. Kangula boite yebe ya e-mail ne tuata pa lien bua kuakija konte webe wa SUNGA.',
  otpVerifyButton: 'Jadika',
  otpResendButton: 'Tuma kabidi e-mail',
  otpEditEmailButton: 'Shintulula e-mail wanyi',
  finalizingTitle: 'Kujikija dienza dia konte webe wa SUNGA',
  finalizingSubtitle:
    'Tudi tulama profil webe mu dikuba ne tulongolola muaba webe.',
  retryFinalizationButton: 'Teta kabidi kujikija',
  continueWithoutPhotoButton: 'Jikija kakuyi tshimfuanyi',
};

export const REGISTER_FLOW_LOCALES: Record<RegistrationLanguageCode, RegisterFlowCopy> = {
  fr: FR_COPY,
  ln: LN_COPY,
  en: EN_COPY,
  sw: SW_COPY,
  kg: KG_COPY,
  lua: LUA_COPY,
};

export const REGISTER_FLOW_ALL_25: Readonly<Record<string, RegisterFlowCopy>> = {
  ...REGISTER_FLOW_LOCALES,
  ...REGISTER_FLOW_INTL_19,
};

export function getRegisterFlowCopy(code: string): RegisterFlowCopy {
  if (REGISTER_FLOW_ALL_25[code]) return REGISTER_FLOW_ALL_25[code];
  const normalized = normalizeLanguageCode(code);
  return REGISTER_FLOW_ALL_25[normalized] ?? FR_COPY;
}

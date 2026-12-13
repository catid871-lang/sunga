import { RegistrationLanguageCode } from '../utils/authValidation';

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
  providerSubmitLabel: 'Continuer vers la vérification',
  providerVerificationReassurance:
    'Aucune pièce d’identité ou certification n’est demandée ici. Vous pourrez compléter votre dossier de vérification ultérieurement depuis votre espace professionnel.',
  otpTitle: 'Vérifiez votre adresse email',
  otpSubtitle:
    'Nous avons envoyé un code à 6 chiffres à votre adresse email. Saisissez-le pour confirmer votre compte.',
  otpVerifyButton: 'Vérifier',
  otpResendButton: 'Renvoyer le code',
  otpEditEmailButton: "Modifier l'adresse email",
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
  providerSubmitLabel: 'Koba na bolukiluki ya email',
  providerVerificationReassurance:
    'Mikanda ya mboka to ya mosala esengami awa te. Okokoka kotinda yango na sima na esika na yo ya mosali misala.',
  otpTitle: 'Tala adresse email na yo',
  otpSubtitle:
    'Totindi kode ya banimero 6 na adresse email na yo. Koma yango mpo na kondimisa konte na yo.',
  otpVerifyButton: 'Ndimisa',
  otpResendButton: 'Tinda lisusu kode',
  otpEditEmailButton: 'Bongisa adresse email',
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
  providerSubmitLabel: 'Continue to verification',
  providerVerificationReassurance:
    'No ID card or certification is required in this step. You can submit verification documents later from your provider space.',
  otpTitle: 'Verify your email address',
  otpSubtitle:
    'We sent a 6-digit code to your email address. Enter it below to confirm your account.',
  otpVerifyButton: 'Verify',
  otpResendButton: 'Resend code',
  otpEditEmailButton: 'Change email address',
  finalizingTitle: 'Finalizing your SUNGA account',
  finalizingSubtitle:
    'Saving your secure profile and preparing your workspace.',
  retryFinalizationButton: 'Retry finalization',
  continueWithoutPhotoButton: 'Finish without profile photo',
};

const SW_COPY: RegisterFlowCopy = {
  ...FR_COPY,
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
  providerCardTitle: 'Ninatoa huduma zangu',
  clientFormTitle: 'Tuunde akaunti yako ya mteja',
  clientSubmitLabel: 'Unda akaunti yangu',
  providerFormTitle: 'Tuunde wasifu wako wa kitaalamu',
  providerSubmitLabel: 'Endelea kwenye uthibitisho',
  otpTitle: 'Thibitisha barua pepe yako',
  otpVerifyButton: 'Thibitisha',
  otpResendButton: 'Tuma tena msimbo',
  otpEditEmailButton: 'Badilisha barua pepe',
};

const KG_COPY: RegisterFlowCopy = {
  ...FR_COPY,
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
  providerCardTitle: 'Mono ke pesa bisalu na mono',
  clientFormTitle: 'Beto sala konte na nge ya kiliya',
  clientSubmitLabel: 'Sala konte na mono',
  providerFormTitle: 'Beto sala profil na nge ya kisalu',
  providerSubmitLabel: 'Landa na ndimisa ya email',
  otpTitle: 'Tala adresi email na nge',
  otpVerifyButton: 'Ndimisa',
  otpResendButton: 'Tinda diaka kode',
  otpEditEmailButton: 'Soba adresi email',
};

const LUA_COPY: RegisterFlowCopy = {
  ...FR_COPY,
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
  providerCardTitle: 'Ndi mfila midimu yanyi',
  clientFormTitle: 'Tuenze konte webe wa musumbi',
  clientSubmitLabel: 'Enza konte wanyi',
  providerFormTitle: 'Tuenze profil webe wa mudimu',
  providerSubmitLabel: 'Tungunuka ku dijadika dia email',
  otpTitle: 'Jadika adrese webe wa email',
  otpVerifyButton: 'Jadika',
  otpResendButton: 'Tuma kabidi kode',
  otpEditEmailButton: 'Shintulula email',
};

export const REGISTER_FLOW_LOCALES: Record<RegistrationLanguageCode, RegisterFlowCopy> = {
  fr: FR_COPY,
  ln: LN_COPY,
  en: EN_COPY,
  sw: SW_COPY,
  kg: KG_COPY,
  lua: LUA_COPY,
};

export function getRegisterFlowCopy(code: RegistrationLanguageCode): RegisterFlowCopy {
  return REGISTER_FLOW_LOCALES[code] ?? FR_COPY;
}

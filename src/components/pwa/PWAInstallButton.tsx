import { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Laptop,
  Share,
  Smartphone,
  Tablet,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

const PUBLISHED_APP_URL =
  'https://ais-pre-tazu3u33rs7fup72cxzoxr-7087498303.europe-west2.run.app';

type PlatformTab = 'android' | 'ios' | 'desktop';

interface PWAInstallGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenOfflineSettings?: () => void;
}

export function PWAInstallGuideModal({
  isOpen,
  onClose,
  onOpenOfflineSettings,
}: PWAInstallGuideModalProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } =
    usePWAInstall();
  const [activeTab, setActiveTab] = useState<PlatformTab>(() => {
    if (isIOS) return 'ios';
    if (isAndroid) return 'android';
    return 'desktop';
  });
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const shareUrl =
    typeof window !== 'undefined' &&
    !window.location.hostname.includes('ais-dev-') &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1'
      ? window.location.origin
      : PUBLISHED_APP_URL;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pwa-install-title"
        className="relative z-10 w-full max-w-lg rounded-xl bg-[var(--mushaf-paper)] border border-[var(--mushaf-border)] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--mushaf-border)]">
          <div>
            <h2
              id="pwa-install-title"
              className="font-display text-xl font-semibold text-[var(--mushaf-ink)]"
            >
              Installer AL-QURAN sur vos appareils
            </h2>
            <p className="text-xs text-[var(--mushaf-ink-muted)] mt-0.5">
              En ligne et hors-ligne sur Android, iPhone, Tablette et Ordinateur
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto mushaf-scroll">
          {/* Native 1-click install if available */}
          {isInstallable && !isInstalled && (
            <div className="p-3.5 rounded-lg bg-[var(--mushaf-emerald-bg)] border border-[var(--mushaf-emerald)]/25 flex items-center justify-between gap-3">
              <div className="text-xs text-[var(--mushaf-ink)]">
                <p className="font-semibold">Installation directe disponible</p>
                <p className="text-[var(--mushaf-ink-muted)] mt-0.5">
                  Ajoutez AL-QURAN comme application sur cet appareil.
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const ok = await install();
                  if (ok) onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#0d4a34] hover:bg-[#0a3b29] text-[#faf6ec] text-xs font-medium shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Installer</span>
              </button>
            </div>
          )}

          {/* Platform selector tabs */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[var(--mushaf-paper-edge)]">
            <button
              type="button"
              onClick={() => setActiveTab('android')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                activeTab === 'android'
                  ? 'bg-[var(--mushaf-paper)] text-[var(--mushaf-ink)] shadow-sm'
                  : 'text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)]'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Android / APK</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ios')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                activeTab === 'ios'
                  ? 'bg-[var(--mushaf-paper)] text-[var(--mushaf-ink)] shadow-sm'
                  : 'text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)]'
              }`}
            >
              <Tablet className="w-3.5 h-3.5" />
              <span>iPhone / iPad</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('desktop')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                activeTab === 'desktop'
                  ? 'bg-[var(--mushaf-paper)] text-[var(--mushaf-ink)] shadow-sm'
                  : 'text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)]'
              }`}
            >
              <Laptop className="w-3.5 h-3.5" />
              <span>Tablette & PC</span>
            </button>
          </div>

          {/* Tab contents */}
          {activeTab === 'android' && (
            <div className="space-y-3 text-xs text-[var(--mushaf-ink)]">
              <div className="p-3.5 rounded-lg border border-[var(--mushaf-border)] space-y-1.5">
                <p className="font-semibold">
                  Option 1 : Installation directe sur Android (sans Play Store)
                </p>
                <ol className="list-decimal list-inside space-y-1 text-[var(--mushaf-ink-muted)] leading-relaxed">
                  <li>Ouvrez le site dans Google Chrome sur votre téléphone ou tablette Android.</li>
                  <li>
                    Appuyez sur le menu <strong>⋮</strong> en haut à droite, puis{' '}
                    <strong>Installer l’application</strong> (ou <strong>Ajouter à l’écran d’accueil</strong>).
                  </li>
                  <li>L’icône AL-QURAN apparaît dans vos applications et s’ouvre en plein écran.</li>
                </ol>
              </div>

              <div className="p-3.5 rounded-lg border border-[var(--mushaf-border)] space-y-2">
                <p className="font-semibold">
                  Option 2 : Compiler votre APK / AAB avec Android Studio
                </p>
                <p className="text-[var(--mushaf-ink-muted)] leading-relaxed">
                  Un projet natif Android Studio prêt à compiler est inclus dans le dossier{' '}
                  <code>android/</code> (via Capacitor). Il embarque toute l’application en local pour éviter l’avertissement « Sources inconnues » lors d’un déploiement par Android Studio ou Play Store :
                </p>
                <ol className="list-decimal list-inside space-y-1 text-[var(--mushaf-ink-muted)] leading-relaxed">
                  <li>
                    Téléchargez/exportez le projet sur votre ordinateur et exécutez{' '}
                    <code>npm install && npm run android:sync</code>.
                  </li>
                  <li>
                    Ouvrez le dossier <code>android/</code> dans <strong>Android Studio</strong>.
                  </li>
                  <li>
                    Lancez directement sur votre téléphone par USB (<strong>Run ▶</strong>) ou générez un bundle signé via{' '}
                    <strong>Build → Generate Signed App Bundle / APK</strong>.
                  </li>
                </ol>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    aria-label="URL publique de l'application"
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md border border-[var(--mushaf-border)] bg-[var(--mushaf-paper-edge)] text-[11px] text-[var(--mushaf-ink)] select-all"
                  />
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[var(--mushaf-border)] hover:bg-[var(--mushaf-paper-edge)] text-xs font-medium shrink-0 cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[var(--mushaf-emerald)]" />
                        <span>Copié</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copier</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'ios' && (
            <div className="p-3.5 rounded-lg border border-[var(--mushaf-border)] space-y-2 text-xs text-[var(--mushaf-ink)]">
              <p className="font-semibold">
                Installer sur iPhone et iPad (Safari)
              </p>
              <ol className="list-decimal list-inside space-y-1.5 text-[var(--mushaf-ink-muted)] leading-relaxed">
                <li>
                  Ouvrez ce site dans <strong>Safari</strong> (obligatoire sur iOS).
                </li>
                <li>
                  Appuyez sur le bouton{' '}
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--mushaf-paper-edge)] text-[var(--mushaf-ink)] font-medium">
                    <Share className="w-3 h-3" /> Partager
                  </span>{' '}
                  dans la barre d’outils.
                </li>
                <li>
                  Faites défiler vers le bas et choisissez{' '}
                  <strong>Sur l’écran d’accueil</strong>.
                </li>
                <li>
                  Appuyez sur <strong>Ajouter</strong> en haut à droite. L’application s’ouvre ensuite en plein écran avec icône dédiée.
                </li>
              </ol>
            </div>
          )}

          {activeTab === 'desktop' && (
            <div className="p-3.5 rounded-lg border border-[var(--mushaf-border)] space-y-2 text-xs text-[var(--mushaf-ink)]">
              <p className="font-semibold">
                Tablette (paysage / portrait) & Ordinateur (Windows / Mac / Linux)
              </p>
              <ol className="list-decimal list-inside space-y-1.5 text-[var(--mushaf-ink-muted)] leading-relaxed">
                <li>
                  Dans <strong>Google Chrome</strong> ou <strong>Microsoft Edge</strong>, cliquez sur l’icône d’installation{' '}
                  <strong>⊕</strong> à droite de la barre d’adresse (ou sur le bouton <strong>Installer</strong> dans l’en-tête).
                </li>
                <li>
                  Sur <strong>macOS Safari</strong> : menu <strong>Fichier → Ajouter au Dock</strong>.
                </li>
                <li>
                  <strong>Affichage adaptatif :</strong> page unique plein écran sur téléphone et tablette portrait, double page ouverte façon Mushaf sur tablette paysage et ordinateur.
                </li>
              </ol>
            </div>
          )}

          {/* Offline reminder */}
          <div className="p-3 rounded-lg bg-[var(--mushaf-paper-edge)] flex items-center justify-between gap-3">
            <p className="text-[11px] text-[var(--mushaf-ink-muted)] leading-snug">
              Les 604 pages et 4 sourates de Mishary sont incluses hors-ligne dès l’installation. Vous pouvez télécharger d’autres voix dans l’onglet Voix & Audio.
            </p>
            {onOpenOfflineSettings && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenOfflineSettings();
                }}
                className="px-2.5 py-1.5 rounded-md border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] hover:bg-[var(--mushaf-emerald-bg)] text-[11px] font-medium text-[var(--mushaf-ink)] shrink-0 cursor-pointer"
              >
                Voix & Audio
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

interface PWAInstallButtonProps {
  onOpenGuide: () => void;
}

export function PWAInstallButton({ onOpenGuide }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, install } = usePWAInstall();

  // Hide header install CTA when already running as an installed app (standalone / APK / iOS home screen)
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    onOpenGuide();
  };

  return (
    <button
      type="button"
      onClick={() => {
        void handleClick();
      }}
      title="Installer l'application (Android, iPhone, Tablette, PC)"
      aria-label="Installer l'application"
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[var(--mushaf-border)] text-xs font-medium text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
    >
      <Download className="w-3.5 h-3.5 text-[var(--mushaf-emerald)]" />
      <span className="hidden md:inline">Installer</span>
    </button>
  );
}

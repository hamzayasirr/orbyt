"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Fingerprint,
  Globe2,
  Loader2,
  Lock,
  XCircle,
} from "lucide-react";
import { APP_CONFIG } from "@/config/app";
import { ACTIVE_CHAIN, getExplorerTxUrl } from "@/config/chains";
import { useWalletUi } from "@/components/providers/WalletUiProvider";
import { UsernameField } from "@/components/profile/UsernameField";
import { WalletAvatar } from "@/components/wallet/WalletAvatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useRegisterProfile, type RegisterPhase } from "@/hooks/useRegisterProfile";
import { REGISTRY_STATUS_MESSAGE, useMyProfile, useUsernameAvailability } from "@/hooks/useSocialRegistry";
import { useWalletIdentity } from "@/hooks/useWalletIdentity";
import { formatTokenAmount, shortenAddress } from "@/lib/blockchain/format";
import { cn } from "@/lib/utils/cn";

type Step = "welcome" | "username" | "review";
const STEPS: Step[] = ["welcome", "username", "review"];
const IN_FLIGHT: RegisterPhase[] = ["awaiting_approval", "submitted", "confirming"];
const STATUS_PHASES: RegisterPhase[] = [...IN_FLIGHT, "registered", "rejected", "failed"];

const stepMotion = {
  initial: { opacity: 0, x: 12 },
  animate: { opacity: 1, x: 0, transition: { duration: 0.22, ease: [0.22, 1, 0.36, 1] as const } },
  exit: { opacity: 0, x: -12, transition: { duration: 0.14 } },
};

/** Profile onboarding: choose a username and register it on-chain. */
export function OnboardingDialog() {
  const router = useRouter();
  const { isOnboardingOpen, setOnboardingOpen, openConnectModal, switchToFuji, isSwitching } = useWalletUi();
  const identity = useWalletIdentity();
  const myProfile = useMyProfile();
  const registration = useRegisterProfile();

  const [step, setStep] = useState<Step>("welcome");
  const [input, setInput] = useState("");
  const { username, state: availability } = useUsernameAvailability(input);

  const inFlight = IN_FLIGHT.includes(registration.phase);
  const showStatus = STATUS_PHASES.includes(registration.phase);
  const { reset: resetRegistration } = registration;

  // Needs a connected wallet: hand over to the connect modal.
  useEffect(() => {
    if (isOnboardingOpen && !identity.isConnected) {
      setOnboardingOpen(false);
      openConnectModal();
    }
  }, [isOnboardingOpen, identity.isConnected, setOnboardingOpen, openConnectModal]);

  // A different account invalidates any in-progress registration (input is kept).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStep((current) => (current === "review" ? "username" : current));
    resetRegistration();
  }, [identity.address, resetRegistration]);

  function handleOpenChange(open: boolean) {
    if (!open && inFlight) return; // keep tracking the pending transaction
    setOnboardingOpen(open);
    if (!open) {
      if (registration.phase === "registered") {
        setInput("");
        setStep("welcome");
      }
      registration.reset();
    }
  }

  async function goToReview() {
    if (availability.status !== "available") return;
    const ok = await registration.prepare(username, identity.balance.value);
    if (ok) setStep("review");
  }

  const alreadyRegistered = myProfile.status === "registered" && registration.phase !== "registered";
  const registryDown = myProfile.status === "registry_unavailable";
  const wrongNetwork = identity.isConnected && !identity.isSupportedNetwork;

  return (
    <Dialog open={isOnboardingOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-[460px] overflow-hidden p-0">
        <div className="px-6 pb-6 pt-6">
          {showStatus ? (
            <RegistrationStatus
              phase={registration.phase}
              error={registration.error}
              hash={registration.hash}
              username={registration.profile?.username ?? username}
              address={identity.address}
              onRetry={() => {
                registration.reset();
                setStep("username");
              }}
              onViewProfile={() => {
                const name = registration.profile?.username;
                handleOpenChange(false);
                if (name) router.push(`/u/${name}`);
              }}
              onClose={() => {
                const wasRegistered = registration.phase === "registered";
                handleOpenChange(false);
                if (wasRegistered) router.push("/");
              }}
            />
          ) : alreadyRegistered && myProfile.status === "registered" ? (
            <div className="text-center">
              <DialogTitle>You already have a profile</DialogTitle>
              <DialogDescription className="mt-1.5">
                This wallet is registered as @{myProfile.profile.username}.
              </DialogDescription>
              <Button
                variant="primary"
                size="lg"
                className="mt-6 w-full"
                onClick={() => {
                  handleOpenChange(false);
                  router.push(`/u/${myProfile.profile.username}`);
                }}
              >
                View profile
              </Button>
            </div>
          ) : registryDown ? (
            <div>
              <DialogTitle>Profiles aren&apos;t available yet</DialogTitle>
              <DialogDescription className="mt-1.5">
                {REGISTRY_STATUS_MESSAGE[myProfile.reason as keyof typeof REGISTRY_STATUS_MESSAGE] ??
                  "Please try again later."}
              </DialogDescription>
            </div>
          ) : (
            <>
              <StepDots current={step} />
              <AnimatePresence mode="wait" initial={false}>
                {step === "welcome" ? (
                  <motion.div key="welcome" {...stepMotion}>
                    <div className="mt-6 flex justify-center">
                      <span className="rounded-full ring-8 ring-primary-muted/50">
                        <WalletAvatar address={identity.address} size={84} />
                      </span>
                    </div>
                    <DialogTitle className="mt-6 text-center text-2xl">Welcome to {APP_CONFIG.name}</DialogTitle>
                    <DialogDescription className="mt-2 text-center">
                      Your wallet is the foundation of your identity here. Claim a username so people can
                      find you.
                    </DialogDescription>
                    <ul className="mt-6 space-y-3 text-sm text-foreground-secondary">
                      <Point icon={Fingerprint}>Your profile belongs to your wallet. Only you can control it.</Point>
                      <Point icon={Globe2}>Your username and wallet address are public.</Point>
                      <Point icon={Lock}>Registering costs a small test-AVAX network fee, nothing else.</Point>
                    </ul>
                    <Button variant="primary" size="lg" className="mt-7 w-full" onClick={() => setStep("username")}>
                      Choose a username
                    </Button>
                  </motion.div>
                ) : step === "username" ? (
                  <motion.div key="username" {...stepMotion}>
                    <div className="mt-6 flex items-center gap-4">
                      <WalletAvatar address={identity.address} size={56} />
                      <div className="min-w-0">
                        <DialogTitle className="text-xl">Choose your username</DialogTitle>
                        <p className="truncate font-mono text-xs text-foreground-secondary">
                          {identity.shortAddress}
                        </p>
                      </div>
                    </div>
                    <DialogDescription className="sr-only">Pick a unique username for your profile.</DialogDescription>
                    <div className="mt-6">
                      <UsernameField value={input} onChange={setInput} state={availability} disabled={registration.phase === "preparing"} />
                    </div>

                    {registration.error ? <ErrorNote>{registration.error}</ErrorNote> : null}

                    {wrongNetwork ? (
                      <Button variant="primary" size="lg" className="mt-6 w-full" onClick={switchToFuji} disabled={isSwitching}>
                        {isSwitching ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                        Switch to Fuji to continue
                      </Button>
                    ) : (
                      <div className="mt-6 grid grid-cols-[auto_1fr] gap-2">
                        <Button variant="secondary" size="lg" onClick={() => setStep("welcome")}>
                          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                          Back
                        </Button>
                        <Button
                          variant="primary"
                          size="lg"
                          disabled={availability.status !== "available" || registration.phase === "preparing"}
                          onClick={() => void goToReview()}
                        >
                          {registration.phase === "preparing" ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                              Preparing…
                            </>
                          ) : (
                            "Continue"
                          )}
                        </Button>
                      </div>
                    )}
                  </motion.div>
                ) : (
                  <motion.div key="review" {...stepMotion}>
                    <DialogTitle className="mt-6 text-xl">Review your identity</DialogTitle>
                    <DialogDescription className="mt-1">Check everything before you confirm in your wallet.</DialogDescription>

                    <div className="mt-5 flex items-center gap-4 rounded-[var(--radius-panel)] bg-surface p-4">
                      <WalletAvatar address={identity.address} size={52} />
                      <div className="min-w-0">
                        <p className="truncate font-display text-xl font-semibold text-foreground">@{username}</p>
                        <p className="truncate font-mono text-xs text-foreground-secondary">{identity.address}</p>
                      </div>
                    </div>

                    <dl className="mt-4 space-y-2 text-sm">
                      <Row label="Network">{ACTIVE_CHAIN.name}</Row>
                      <Row label="Network fee (max)">
                        {registration.maxFee !== null ? `≤ ${formatTokenAmount(registration.maxFee, 18, 6)} AVAX` : "Unavailable"}
                      </Row>
                    </dl>

                    <div className="mt-4 space-y-2 rounded-[var(--radius-card)] bg-warning-muted px-4 py-3 text-xs leading-relaxed text-foreground-secondary">
                      <p>
                        <span className="font-semibold text-foreground">Usernames can&apos;t be changed</span> after
                        registration (for now).
                      </p>
                      <p>Registration is a public blockchain transaction linking @{username} to your wallet.</p>
                    </div>

                    {registration.error ? <ErrorNote>{registration.error}</ErrorNote> : null}

                    <div className="mt-6 grid grid-cols-[auto_1fr] gap-2">
                      <Button variant="secondary" size="lg" onClick={() => { registration.reset(); setStep("username"); }}>
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        Back
                      </Button>
                      <Button
                        variant="primary"
                        size="lg"
                        disabled={wrongNetwork || registration.phase !== "ready"}
                        onClick={() => void registration.register(username)}
                      >
                        Register @{username}
                      </Button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function StepDots({ current }: { current: Step }) {
  const index = STEPS.indexOf(current);
  return (
    <div className="flex items-center gap-1.5" aria-label={`Step ${index + 1} of ${STEPS.length}`}>
      {STEPS.map((step, i) => (
        <span
          key={step}
          className={cn(
            "h-1.5 rounded-full transition-all duration-200",
            i === index ? "w-6 bg-primary" : i < index ? "w-1.5 bg-primary/60" : "w-1.5 bg-border"
          )}
        />
      ))}
    </div>
  );
}

function Point({ icon: Icon, children }: { icon: typeof Fingerprint; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-muted text-primary-soft">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
      <span className="pt-1">{children}</span>
    </li>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-foreground-secondary">{label}</dt>
      <dd className="text-right text-foreground">{children}</dd>
    </div>
  );
}

function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="mt-4 flex items-start gap-2 rounded-[var(--radius-button)] bg-destructive-muted px-3 py-2.5 text-xs text-destructive">
      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {children}
    </p>
  );
}

const STATUS_COPY: Partial<Record<RegisterPhase, { title: string; body: string }>> = {
  awaiting_approval: { title: "Confirm in your wallet", body: "Approve the registration in your wallet to continue." },
  submitted: { title: "Registration submitted", body: "Waiting for Avalanche Fuji to include it…" },
  confirming: { title: "Confirming registration", body: "Waiting for the transaction receipt…" },
  registered: { title: "", body: "Your profile is live on Avalanche Fuji." },
  rejected: { title: "Registration cancelled", body: "" },
  failed: { title: "Registration failed", body: "" },
};

interface RegistrationStatusProps {
  phase: RegisterPhase;
  error: string | null;
  hash?: `0x${string}`;
  username: string;
  address?: `0x${string}`;
  onRetry: () => void;
  onViewProfile: () => void;
  onClose: () => void;
}

function RegistrationStatus({ phase, error, hash, username, address, onRetry, onViewProfile, onClose }: RegistrationStatusProps) {
  const copy = STATUS_COPY[phase];
  const pending = IN_FLIGHT.includes(phase);
  const success = phase === "registered";

  return (
    <div className="flex flex-col items-center pt-2 text-center" aria-live="polite">
      {success ? (
        <motion.span initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="rounded-full ring-8 ring-success-muted">
          <WalletAvatar address={address} size={84} />
        </motion.span>
      ) : pending ? (
        <Loader2 className="h-12 w-12 animate-spin text-primary" aria-hidden="true" />
      ) : (
        <XCircle className="h-12 w-12 text-destructive" aria-hidden="true" />
      )}

      <DialogTitle className="mt-5 text-xl">
        {success ? `Welcome to ${APP_CONFIG.name}, @${username}` : copy?.title}
      </DialogTitle>
      <DialogDescription className="mt-1.5">{error ?? copy?.body}</DialogDescription>

      {success ? (
        <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-success">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          Confirmed on-chain
        </p>
      ) : null}

      {hash ? (
        <a
          href={getExplorerTxUrl(hash)}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex max-w-full items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 font-mono text-xs text-foreground-secondary transition-colors hover:text-foreground"
        >
          <span className="truncate">{shortenAddress(hash, 10, 8)}</span>
          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </a>
      ) : null}

      {success ? (
        <div className="mt-6 grid w-full grid-cols-2 gap-2">
          <Button variant="secondary" size="lg" onClick={onClose}>
            Go to feed
          </Button>
          <Button variant="primary" size="lg" onClick={onViewProfile}>
            View profile
          </Button>
        </div>
      ) : !pending ? (
        <div className="mt-6 grid w-full grid-cols-2 gap-2">
          <Button variant="secondary" size="lg" onClick={onClose}>
            Close
          </Button>
          <Button variant="primary" size="lg" onClick={onRetry}>
            Try again
          </Button>
        </div>
      ) : null}
    </div>
  );
}

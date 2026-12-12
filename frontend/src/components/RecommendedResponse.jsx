import { AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react";
import { Card } from "./ui";

const GUIDANCE = {
  safe: {
    title: "No known threat indicators found",
    intro: "The scan did not identify a strong phishing signal. This is not proof that the sender or content is genuine.",
    steps: [
      "Check that you expected this link or message and recognize its source.",
      "If it claims to be from a bank, mobile-money provider or government service, verify it using the official app or a contact method you already trust.",
      "Never share an OTP, PIN, password or recovery code in response to an unsolicited message.",
    ],
  },
  suspicious: {
    title: "Treat this message as untrusted",
    intro: "The result contains warning signs, but it is not a confirmed incident by itself.",
    steps: [
      "Do not open the link, reply to the message, download attachments or provide credentials, payment details or OTPs.",
      "Verify the request independently through the organisation's official app, website typed manually, or a known phone number.",
      "Preserve the original message or URL and sender details as evidence; report it to the platform that delivered it or your organisation's security contact.",
    ],
  },
  malicious: {
    title: "Do not interact with this message",
    intro: "The scan found multiple strong phishing indicators. Escalate it for review rather than testing the link yourself.",
    steps: [
      "Do not click, reply, forward to colleagues as a live link, pay, or open attachments.",
      "Preserve the original message or URL, sender details and scan result. Report it to your security team or service provider and request blocking where appropriate.",
      "If you entered a password or OTP, use a trusted device to change the affected password, revoke active sessions and enable MFA. Contact your bank or mobile-money provider immediately if financial details or funds were involved.",
      "If you opened or ran an attachment, stop using the affected device for sensitive activity and contact your IT/security team for containment guidance.",
    ],
  },
  very_malicious: {
    title: "High-risk threat — escalate immediately",
    intro: "The scan assigned the highest risk category. Avoid further interaction and follow your organisation's incident-response process.",
    steps: [
      "Do not visit the destination, reply, download files or share the message with others except through approved evidence-handling procedures.",
      "Preserve the original message and scan evidence. Ask your security administrator to block the sender/domain and check whether other users received it.",
      "If anyone disclosed credentials, revoke sessions and reset credentials from a trusted device. Contact the bank or payment provider immediately if money or financial details may be exposed.",
      "If malware may have executed, isolate the affected device from networks when safe to do so and involve IT/security. Do not delete evidence or attempt self-remediation before advice.",
    ],
  },
};

export default function RecommendedResponse({ verdict }) {
  const key = String(verdict || "").toLowerCase();
  const guidance = GUIDANCE[key] || GUIDANCE.suspicious;
  const isSafe = key === "safe";
  const isHighRisk = key === "malicious" || key === "very_malicious";
  const Icon = isSafe ? CheckCircle2 : isHighRisk ? ShieldAlert : AlertTriangle;

  return (
    <Card className="mt-5 p-5 sm:p-6" aria-labelledby="recommended-response-title">
      <div className="flex items-start gap-3">
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${isSafe ? "bg-signal/10 text-signal" : isHighRisk ? "bg-danger/10 text-danger" : "bg-caution/15 text-ink"}`}>
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-ink/40">Recommended next steps</p>
          <h2 id="recommended-response-title" className="mt-1 text-sm font-semibold text-ink">{guidance.title}</h2>
          <p className="mt-1 text-xs leading-5 text-ink/60">{guidance.intro}</p>
        </div>
      </div>
      <ol className="mt-4 space-y-2.5 pl-5">
        {guidance.steps.map((step, index) => (
          <li key={index} className="list-decimal pl-1 text-xs leading-5 text-ink/70">{step}</li>
        ))}
      </ol>
      <p className="mt-4 border-t border-line pt-3 text-[10px] leading-5 text-ink/40">
        This is general defensive guidance, not a forensic conclusion. Follow your organisation's approved incident-response and evidence-handling policies.
      </p>
    </Card>
  );
}

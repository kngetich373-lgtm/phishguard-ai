import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Check, ShieldCheck, ArrowRight, LoaderCircle } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { createBillingCheckout, fetchBillingPlans } from "../api/client";

const money = (minor, currency) => new Intl.NumberFormat(undefined, {
  style: "currency",
  currency,
  maximumFractionDigits: currency === "KES" ? 0 : 2,
}).format(minor / 100);

export default function Pricing() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [currency, setCurrency] = useState("KES");
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [checkoutPlan, setCheckoutPlan] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetchBillingPlans()
      .then(({ data }) => { if (active) setPlans(data.plans || []); })
      .catch(() => { if (active) setError("Plans are temporarily unavailable. Please refresh and try again."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const subscribe = async (planId) => {
    if (!user) {
      navigate("/login?next=/pricing");
      return;
    }
    setCheckoutPlan(planId);
    setError("");
    try {
      const { data } = await createBillingCheckout({ plan_id: planId, currency });
      if (!data.checkout_url || !data.checkout_url.startsWith("https://")) {
        throw new Error("The payment provider did not return a valid checkout link.");
      }
      window.location.assign(data.checkout_url);
    } catch (err) {
      setError(err.response?.data?.detail || "Checkout could not be started. No payment has been taken.");
      setCheckoutPlan("");
    }
  };

  const paidPlans = plans.filter((plan) => plan.id !== "free");
  return (
    <div className="min-h-full bg-[#FFFEFB] px-4 py-10 sm:px-6 lg:px-10">
      <div className="mx-auto max-w-6xl">
        <div className="mx-auto max-w-2xl text-center">
          <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-forest text-white"><ShieldCheck className="h-6 w-6" /></div>
          <p className="text-xs font-bold uppercase tracking-[.18em] text-orange">Simple, transparent plans</p>
          <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-ink sm:text-5xl">Protection that grows with you.</h1>
          <p className="mt-4 text-sm leading-7 text-ink/60 sm:text-base">Start free. Upgrade when you need more scanning capacity and protection for the people or teams you care about.</p>
          <div className="mt-6 inline-flex rounded-xl border border-line bg-white p-1 shadow-sm">
            {["KES", "USD"].map((item) => (
              <button key={item} type="button" onClick={() => setCurrency(item)} className={`rounded-lg px-5 py-2 text-sm font-semibold transition ${currency === item ? "bg-forest text-white" : "text-ink/60 hover:bg-surface"}`}>{item}</button>
            ))}
          </div>
        </div>

        {error && <div role="alert" className="mx-auto mt-7 max-w-2xl rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
        {loading ? <div className="py-16 text-center text-sm text-ink/50">Loading plans…</div> : (
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {paidPlans.map((plan, index) => (
              <article key={plan.id} className={`relative flex flex-col rounded-2xl border p-6 shadow-sm ${index === 1 ? "border-orange/50 bg-[#FFF9F4] ring-1 ring-orange/20" : "border-line bg-white"}`}>
                {index === 1 && <span className="absolute -top-3 left-6 rounded-full bg-orange px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white">Popular</span>}
                <h2 className="font-display text-xl font-bold text-ink">{plan.name}</h2>
                <p className="mt-2 min-h-10 text-sm leading-6 text-ink/55">{plan.id === "personal_pro" ? "More protection for everyday browsing." : plan.id === "family" ? "A shared layer of protection for your household." : "Security visibility for growing teams."}</p>
                <div className="mt-5 flex items-baseline gap-1">
                  <span className="font-display text-4xl font-bold tracking-tight text-ink">{money(plan.prices[currency], currency)}</span>
                  <span className="text-sm text-ink/50">/ month</span>
                </div>
                <p className="mt-1 text-xs text-ink/45">Billed monthly. Manual renewal.</p>
                <div className="mt-4 rounded-xl bg-surface/70 p-3">
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-ink/45">Monthly scan allowance</p>
                  <p className="text-sm font-semibold text-ink">{Number(plan.limits?.url_scans_monthly || 0).toLocaleString()} URL scans</p>
                  <p className="mt-1 text-xs text-ink/55">{Number(plan.limits?.sms_scans_monthly || 0).toLocaleString()} SMS · {Number(plan.limits?.email_scans_monthly || 0).toLocaleString()} email scans</p>
                  {plan.shared_team_quota && <p className="mt-2 text-[11px] font-medium text-forest">Shared across your workspace</p>}
                </div>
                <div className="my-6 h-px bg-line" />
                <ul className="flex-1 space-y-3">
                  {(plan.features || []).map((feature) => <li key={feature} className="flex gap-2.5 text-sm text-ink/70"><Check className="mt-0.5 h-4 w-4 shrink-0 text-forest" />{feature}</li>)}
                </ul>
                <button type="button" onClick={() => subscribe(plan.id)} disabled={!!checkoutPlan} className="mt-7 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-forest px-4 py-3 text-sm font-semibold text-white transition hover:bg-forest-deep disabled:cursor-wait disabled:opacity-60">
                  {checkoutPlan === plan.id ? <><LoaderCircle className="h-4 w-4 animate-spin" /> Opening checkout…</> : <>Choose {plan.name}<ArrowRight className="h-4 w-4" /></>}
                </button>
              </article>
            ))}
          </div>
        )}
        <div className="mt-8 rounded-2xl border border-line bg-white p-6 text-center">
          <h2 className="font-display text-lg font-semibold text-ink">Need a larger deployment?</h2>
          <p className="mt-2 text-sm text-ink/55">Enterprise licensing, custom quotas and integrations can be discussed with our team.</p>
          <Link to="/" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-forest hover:underline">Explore PhishGuard AI <ArrowRight className="h-4 w-4" /></Link>
        </div>
        <p className="mx-auto mt-6 max-w-3xl text-center text-xs leading-5 text-ink/40">Payment checkout is hosted by Flutterwave. Your plan is activated only after PhishGuard verifies the transaction directly with the payment provider. M-Pesa and card availability depend on your merchant account settings and the customer's region.</p>
      </div>
    </div>
  );
}

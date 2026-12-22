import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, CircleAlert, LoaderCircle, ShieldCheck } from "lucide-react";
import { verifyBillingCheckout } from "../api/client";

export default function BillingReturn() {
  const [params] = useSearchParams();
  const [state, setState] = useState("checking");
  const [message, setMessage] = useState("Confirming your payment securely…");

  useEffect(() => {
    let active = true;
    const status = params.get("status");
    const txRef = params.get("tx_ref");
    const transactionId = params.get("transaction_id");
    if (status !== "successful" || !txRef || !transactionId) {
      setState("incomplete");
      setMessage("The payment was not confirmed. Your account has not been upgraded.");
      return () => { active = false; };
    }
    verifyBillingCheckout({ tx_ref: txRef, transaction_id: transactionId })
      .then(() => {
        if (active) {
          setState("success");
          setMessage("Your payment has been verified and your subscription is active.");
        }
      })
      .catch((error) => {
        if (active) {
          setState("incomplete");
          setMessage(error.response?.data?.detail || "We could not verify this payment yet. Your account has not been upgraded.");
        }
      });
    return () => { active = false; };
  }, [params]);

  const success = state === "success";
  return (
    <main className="grid min-h-screen place-items-center bg-[#FFFEFB] px-4 py-12">
      <section className="w-full max-w-lg rounded-2xl border border-line bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-forest text-white"><ShieldCheck className="h-7 w-7" /></div>
        {state === "checking" ? <LoaderCircle className="mx-auto h-8 w-8 animate-spin text-forest" /> : success ? <CheckCircle2 className="mx-auto h-9 w-9 text-forest" /> : <CircleAlert className="mx-auto h-9 w-9 text-orange" />}
        <h1 className="mt-4 font-display text-2xl font-bold text-ink">{state === "checking" ? "Verifying payment" : success ? "Payment confirmed" : "Payment not confirmed"}</h1>
        <p role="status" className="mt-3 text-sm leading-6 text-ink/60">{message}</p>
        <Link to={success ? "/dashboard" : "/pricing"} className="mt-7 inline-flex min-h-11 items-center justify-center rounded-xl bg-forest px-5 py-3 text-sm font-semibold text-white hover:bg-forest-deep">{success ? "Continue to PhishGuard" : "Return to plans"}</Link>
      </section>
    </main>
  );
}

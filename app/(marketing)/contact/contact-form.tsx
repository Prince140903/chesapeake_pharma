"use client";

import { FormEvent, useState } from "react";
import { Mail, MapPin, Send, Phone } from "lucide-react";
import { StatusLine } from "@/components/ui";
import { ContactPageContent } from "@/lib/content-schema";

export function ContactForm({ content }: { content: ContactPageContent }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [organization, setOrganization] = useState("");
  const [message, setMessage] = useState("");
  const [captchaA, setCaptchaA] = useState(3);
  const [captchaB, setCaptchaB] = useState(7);
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setSubmitted(false);

    try {
      const response = await fetch("/api/send-contact-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          organization,
          message,
          captchaA,
          captchaB,
          captchaAnswer: Number(captchaAnswer),
        }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Failed to send message.");
      }

      setSubmitted(true);
      setName("");
      setEmail("");
      setOrganization("");
      setMessage("");
      setCaptchaAnswer("");
      setCaptchaA(Math.floor(Math.random() * 12) + 1);
      setCaptchaB(Math.floor(Math.random() * 12) + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container-shell py-20 lg:py-28">
      <div className="grid gap-16 lg:grid-cols-[.75fr_1.25fr]">
        <div>
          <p className="eyebrow">{content.eyebrow}</p>
          <h1 className="mt-5 text-5xl font-bold leading-tight text-navy">
            {content.title}
          </h1>
          <p className="mt-6 text-lg leading-8 text-muted">
            {content.subtitle}
          </p>
          <div className="mt-10 grid gap-4 text-sm text-muted">
            <p className="flex gap-3">
              <Mail className="text-teal" size={18} />
              <a href={`mailto:${content.email}`} className="transition hover:text-teal font-semibold">
                {content.email}
              </a>
            </p>
            {content.location && (
              <p className="flex gap-3">
                <MapPin className="text-teal" size={18} /> {content.location}
              </p>
            )}
            {content.phone && (
              <p className="flex gap-3">
                <Phone className="text-teal" size={18} /> {content.phone}
              </p>
            )}
          </div>
        </div>

        <form onSubmit={submit} className="rounded-[26px] border border-line bg-white p-7 shadow-soft sm:p-9">
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="text-sm font-semibold text-navy">
              Your name
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="input-control mt-2"
                placeholder="Full name"
              />
            </label>
            <label className="text-sm font-semibold text-navy">
              Work email
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input-control mt-2"
                placeholder="name@company.com"
              />
            </label>
          </div>
          <label className="mt-5 block text-sm font-semibold text-navy">
            Organization
            <input
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              className="input-control mt-2"
              placeholder="Company or institution"
            />
          </label>
          <label className="mt-5 block text-sm font-semibold text-navy">
            How can we help?
            <textarea
              required
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="input-control mt-2 resize-y"
              placeholder="Tell us what you are trying to make clearer."
            />
          </label>
          <label className="mt-5 block text-sm font-semibold text-navy">
            Security check: What is {captchaA} + {captchaB}?
            <input
              required
              type="number"
              inputMode="numeric"
              value={captchaAnswer}
              onChange={(e) => setCaptchaAnswer(e.target.value)}
              className="input-control mt-2"
              placeholder="Enter the sum"
            />
          </label>
          {error && (
            <div className="mt-5">
              <StatusLine type="error">
                <span>{error}</span>
              </StatusLine>
            </div>
          )}
          {submitted && (
            <div className="mt-5">
              <StatusLine type="success">
                <span>
                  <strong>Thank you.</strong> Your message has been received and our advisory team will be in touch shortly.
                </span>
              </StatusLine>
            </div>
          )}
          <button disabled={submitting} className="button-primary mt-6 gap-2 disabled:opacity-60" type="submit">
            {submitting ? "Sending..." : "Send message"} <Send size={16} />
          </button>
        </form>
      </div>
    </div>
  );
}


import { NextRequest, NextResponse } from "next/server";
import { formatUSDate, formatUSTime } from "@/lib/timezone";

async function sendEmailJS(
  templateId: string | undefined,
  templateParams: Record<string, unknown>
) {
  const serviceId =
    process.env.EMAILJS_SERVICE_ID;
  const publicKey =
    process.env.EMAILJS_PUBLIC_KEY;

  if (!serviceId || !templateId || !publicKey) {
    throw new Error(
      "EmailJS is not configured. Please set EMAILJS_SERVICE_ID, EMAILJS_PUBLIC_KEY, and the contact template IDs in .env."
    );
  }

  const response = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(10000),
    body: JSON.stringify({
      service_id: serviceId,
      template_id: templateId,
      user_id: publicKey,
      template_params: templateParams,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    let errorData: unknown = errorText;
    try {
      errorData = JSON.parse(errorText);
    } catch {
      // keep raw text
    }
    return { ok: false, status: response.status, errorData };
  }

  return { ok: true, status: 200, errorData: null };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, email, organization, message, captchaA, captchaB, captchaAnswer } = body;

    if (!name || !email || !message) {
      return NextResponse.json(
        { error: "Name, email, and message are required." },
        { status: 400 }
      );
    }

    if (
      typeof captchaA !== "number" ||
      typeof captchaB !== "number" ||
      Number(captchaAnswer) !== captchaA + captchaB
    ) {
      return NextResponse.json(
        { error: "Incorrect security check answer. Please try again." },
        { status: 400 }
      );
    }

    const adminEmail =
      process.env.NEXT_PUBLIC_ADMIN_EMAIL || "chesapeakepharm@gmail.com";
    const nowIso = new Date().toISOString();
    const submissionDate = formatUSDate(nowIso);
    const submissionTime = formatUSTime(nowIso);

    const commonParams = {
      user_name: name,
      user_email: email,
      organization: organization || "N/A",
      message,
      submission_date: submissionDate,
      submission_time: submissionTime,
      admin_email: adminEmail,
    };

    // 3. Client acknowledgement email
    const clientAckResult = await sendEmailJS(
      process.env.EMAILJS_CONTACT_ACK_TEMPLATE_ID,
      {
        ...commonParams,
        to_email: email,
      }
    );

    if (!clientAckResult.ok) {
      console.error("EmailJS contact ack error:", clientAckResult.errorData);
      return NextResponse.json(
        {
          error: "Failed to send acknowledgement email",
          details: clientAckResult.errorData,
        },
        { status: clientAckResult.status }
      );
    }

    // 4. Owner notification email
    const ownerNotifyResult = await sendEmailJS(
      process.env.EMAILJS_CONTACT_ADMIN_TEMPLATE_ID,
      {
        ...commonParams,
        to_email: adminEmail,
      }
    );

    if (!ownerNotifyResult.ok) {
      console.error(
        "EmailJS contact owner notify error:",
        ownerNotifyResult.errorData
      );
      return NextResponse.json(
        {
          error: "Failed to send owner notification email",
          details: ownerNotifyResult.errorData,
        },
        { status: ownerNotifyResult.status }
      );
    }

    return NextResponse.json(
      { success: true, message: "Enquiry emails sent successfully" },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error in contact email API route:", error);
    return NextResponse.json(
      {
        error: "Internal server error",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}

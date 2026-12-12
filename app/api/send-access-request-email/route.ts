import { NextRequest, NextResponse } from "next/server";
import { formatUSDate, formatUSTime } from "@/lib/timezone";
import { verifyAdminSession } from "@/lib/supabase/admin-auth";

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
      "EmailJS is not configured. Please set EMAILJS_SERVICE_ID, EMAILJS_PUBLIC_KEY, and the template IDs in .env."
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
    const {
      type = "request",
      adminEmail,
      requestData,
      requestId,
      email,
      fullName,
      password,
      databases,
      startDate,
      endDate,
      loginLink,
      reason,
    } = body;

    const resolvedAdminEmail =
      adminEmail ||
      process.env.NEXT_PUBLIC_ADMIN_EMAIL ||
      "chesapeakepharm@gmail.com";

    // 1. Admin notification of new client registration / access request
    if (type === "request") {
      if (!requestData) {
        return NextResponse.json(
          { error: "Missing required fields for request email" },
          { status: 400 }
        );
      }

      const templateId =
        process.env.EMAILJS_REQUEST_TEMPLATE_ID;

      const nowIso = new Date().toISOString();
      const result = await sendEmailJS(templateId, {
        to_email: resolvedAdminEmail,
        admin_email: resolvedAdminEmail,
        user_name: requestData.full_name,
        user_email: requestData.email,
        company_name: requestData.company_name || "N/A",
        request_id: requestId || "N/A",
        submission_date: formatUSDate(nowIso),
        submission_time: formatUSTime(nowIso),
        action_note:
          "Please review this registration and accept or reject the admission once the payment part is completed.",
      });

      if (!result.ok) {
        console.error("EmailJS error:", result.errorData);
        return NextResponse.json(
          {
            error: "Failed to send admin notification email",
            details: result.errorData,
          },
          { status: result.status }
        );
      }

      // Send acknowledgement auto-reply to the client using the Contact Ack template
      const ackTemplateId =
        process.env.EMAILJS_CONTACT_ACK_TEMPLATE_ID;
      if (ackTemplateId && requestData.email) {
        const ackResult = await sendEmailJS(ackTemplateId, {
          to_email: requestData.email,
          user_name: requestData.full_name,
          user_email: requestData.email,
          organization: requestData.company_name || "N/A",
          message: `Access request submitted for ${requestData.company_name || "Chesapeake"}.`,
          submission_date: formatUSDate(nowIso),
          submission_time: formatUSTime(nowIso),
          admin_email: resolvedAdminEmail,
        });

        if (!ackResult.ok) {
          console.error("EmailJS client ack error:", ackResult.errorData);
        }
      }

      return NextResponse.json(
        { success: true, message: "Admin notification email sent successfully" },
        { status: 200 }
      );
    }

    // 2. Dynamic decision email (approval or rejection) using a single EmailJS template
    if (type === "approval" || type === "rejection") {
      const internalSecret = request.headers.get("x-internal-secret");
      const hasValidInternalSecret =
        Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY) &&
        internalSecret === process.env.SUPABASE_SERVICE_ROLE_KEY;

      if (!hasValidInternalSecret) {
        const auth = await verifyAdminSession();
        if (!auth.isAuthenticated) {
          return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }
        if (!auth.isAdmin) {
          return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }
      }

      const isApproved = type === "approval";

      if (isApproved) {
        if (
          !email ||
          !fullName ||
          !databases ||
          !startDate ||
          !endDate ||
          !loginLink
        ) {
          return NextResponse.json(
            { error: "Missing required fields for approval email" },
            { status: 400 }
          );
        }
      } else {
        if (!email || !fullName || !reason) {
          return NextResponse.json(
            { error: "Missing required fields for rejection email" },
            { status: 400 }
          );
        }
      }

      const templateId =
        process.env.EMAILJS_DECISION_TEMPLATE_ID;

      let durationDays = 0;
      if (isApproved) {
        const start = new Date(startDate);
        const end = new Date(endDate);
        durationDays = Math.max(
          0,
          Math.floor((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24))
        );
      }

      const result = await sendEmailJS(templateId, {
        to_email: email,
        user_name: fullName,
        admin_email: resolvedAdminEmail,
        is_approved: isApproved,
        is_rejected: !isApproved,
        status_label: isApproved ? "Approved" : "Rejected",
        status_title: isApproved
          ? "Your Access Request Has Been Approved"
          : "Update on Your Access Request",
        status_message: isApproved
          ? "Your registration has been approved. You can now sign in using your generated temporary password below."
          : "Thank you for your interest. Unfortunately, your access request was not approved at this time.",
        databases: isApproved
          ? databases === "both"
            ? "DB1 and DB2"
            : databases
          : "",
        recovery_link: isApproved ? body.recoveryLink || loginLink : "",
        login_link: isApproved ? loginLink : "",
        start_date: isApproved ? formatUSDate(startDate) : "",
        end_date: isApproved ? formatUSDate(endDate) : "",
        duration_days: isApproved ? durationDays : "",
        reason: isApproved ? "" : reason,
      });

      if (!result.ok) {
        console.error(`EmailJS ${type} email error:`, result.errorData);
        return NextResponse.json(
          {
            error: `Failed to send ${type} email`,
            details: result.errorData,
          },
          { status: result.status }
        );
      }

      return NextResponse.json(
        {
          success: true,
          message: isApproved
            ? "Approval email with credentials sent successfully"
            : "Rejection email sent successfully",
        },
        { status: 200 }
      );
    }

    return NextResponse.json({ error: "Invalid email type" }, { status: 400 });
  } catch (error) {
    console.error("Error in email API route:", error);
    return NextResponse.json(
      {
        error: "Internal server error",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}

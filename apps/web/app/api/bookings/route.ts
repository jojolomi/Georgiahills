import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createBooking } from "../../../lib/server/bookings-store";
import { computeLeadRiskProfile } from "../../../lib/server/risk";

const bookingSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(6).max(32).optional(),
  destinationSlug: z.string().min(2).max(120),
  travelDate: z.string().min(4),
  guests: z.number().int().min(1).max(30),
  amount: z.number().nonnegative().optional(),
  currency: z.string().length(3).optional(),
  notes: z.string().max(2000).optional()
});

function getIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return "unknown";
}

export async function POST(request: NextRequest) {
  try {
    const payload = await request.json();
    const validated = bookingSchema.safeParse(payload);

    if (!validated.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          issues: validated.error.flatten()
        },
        { status: 400 }
      );
    }

    const userAgent = request.headers.get("user-agent") || "unknown";
    const ip = getIp(request);
    const referer = request.headers.get("referer") || "";

    const riskProfile = computeLeadRiskProfile({
      fullName: validated.data.fullName,
      notes: validated.data.notes,
      userAgent,
      phone: validated.data.phone
    });

    if (riskProfile.hardBlock) {
      return NextResponse.json(
        { error: "Suspicious activity detected", code: "blocked_bot" },
        { status: 403 }
      );
    }

    const booking = await createBooking({
      ...validated.data,
      paymentStatus: "unpaid",
      // Metadata for backend triggers and risk profiling
      userAgent,
      ip,
      referer,
      riskProfile
    } as any);

    return NextResponse.json(
      {
        booking,
        reviewRequired: riskProfile.reviewRequired
      },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json(
      {
        error: "Failed to create booking",
        message: error instanceof Error ? error.message : "Unknown error"
      },
      { status: 500 }
    );
  }
}

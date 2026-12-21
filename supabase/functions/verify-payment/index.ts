
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const respond = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });

Deno.serve(async (req: Request) => {

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {

    if (req.method !== "POST") {
      return respond({ error: "Method not allowed" }, 405);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !anonKey || !serviceKey) {
      return respond(
        { error: "Server configuration missing" },
        500
      );
    }

    const authHeader = req.headers.get("Authorization");

    if (!authHeader) {
      return respond(
        { error: "Authentication required" },
        401
      );
    }

    // Verify authenticated user
    const authClient = createClient(
      supabaseUrl,
      anonKey,
      {
        global: {
          headers: {
            Authorization: authHeader,
          },
        },
      }
    );

    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser();

    if (authError || !user) {
      return respond(
        { error: "Invalid session" },
        401
      );
    }

    // Service-role client
    const adminClient = createClient(
      supabaseUrl,
      serviceKey,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      }
    );

    // Verify active administrator
    const { data: adminRecord, error: adminError } =
      await adminClient
        .from("admin_users")
        .select("user_id")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .maybeSingle();

    if (adminError || !adminRecord) {
      return respond(
        { error: "Only active administrators can verify payments" },
        403
      );
    }

    const body = await req.json();

    const paymentId = body.payment_id;

    const transactionId =
      typeof body.transaction_id === "string"
        ? body.transaction_id.trim()
        : "";

    if (
      typeof paymentId !== "string" ||
      !transactionId ||
      transactionId.length < 4 ||
      transactionId.length > 100
    ) {
      return respond(
        { error: "Valid payment ID and transaction ID are required" },
        400
      );
    }

    // Fetch payment
    const { data: payment, error: paymentError } =
      await adminClient
        .from("payments")
        .select("id, order_id, amount, currency, status, gateway")
        .eq("id", paymentId)
        .maybeSingle();

    if (paymentError || !payment) {
      return respond(
        { error: "Payment not found" },
        404
      );
    }

    if (payment.gateway !== "upi_manual") {
      return respond(
        { error: "Unsupported payment method" },
        400
      );
    }

    if (payment.status === "success") {
      return respond({
        success: true,
        message: "Payment already verified",
      });
    }

    if (payment.status !== "pending") {
      return respond(
        { error: "Payment is not pending" },
        400
      );
    }

    // Prevent reuse of an existing transaction ID
    const { data: duplicateTransaction, error: duplicateError } =
      await adminClient
        .from("payments")
        .select("id")
        .eq("gateway_payment_id", transactionId)
        .neq("id", payment.id)
        .maybeSingle();

    if (duplicateError) {
      throw duplicateError;
    }

    if (duplicateTransaction) {
      return respond(
        { error: "This transaction ID is already associated with another payment" },
        409
      );
    }

    // Fetch and validate order
    const { data: order, error: orderError } =
      await adminClient
        .from("orders")
        .select("id, user_id, total_amount, currency, status")
        .eq("id", payment.order_id)
        .maybeSingle();

    if (orderError || !order) {
      return respond(
        { error: "Order not found" },
        404
      );
    }

    if (
      Number(payment.amount) !== Number(order.total_amount) ||
      payment.currency !== order.currency ||
      order.status !== "pending"
    ) {
      return respond(
        { error: "Order and payment details do not match" },
        400
      );
    }

    /*
      IMPORTANT:
      Admin must independently check the actual incoming
      bank/UPI transaction before this RPC is called.

      This is manual verification, NOT Paytm API verification.
    */

    const { data: result, error: completionError } =
      await adminClient.rpc("complete_verified_payment", {
        p_payment_id: payment.id,
        p_gateway_payment_id: transactionId,
        p_gateway_signature_verified: true,
        p_webhook_event_id: null,
      });

    if (completionError) {
      console.error(
        "Payment completion error:",
        completionError
      );

      return respond(
        { error: "Unable to complete payment verification" },
        500
      );
    }

    return respond({
      success: true,
      message: "Manual payment verification completed",
      result,
    });

  } catch (error) {

    console.error("Verify payment error:", error);

    return respond(
      { error: "Payment verification failed" },
      500
    );
  }

});

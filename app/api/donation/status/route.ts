import { NextRequest, NextResponse } from "next/server";
import {authorizePaymentMutation} from "@/lib/payment-authority";
import {
  getDonationByOrderId,
  verifyAndSyncCasakuTransaction,
} from "@/lib/payments/casaku-settlement";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function statusJson(body: unknown, init: { status?: number } = {}) {
  return NextResponse.json(body, { ...init, headers: { "Cache-Control": "private, no-store, max-age=0", "X-Content-Type-Options": "nosniff" } });
}

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const orderId = (searchParams.get("orderId") || searchParams.get("order_id") || "").trim();

    if (!orderId || orderId.length > 300) {
      return statusJson(
        { success: false, message: "Order ID tidak ditemukan." },
        { status: 400 }
      );
    }

    // Ambil data transaksi berdasarkan orderId
    let transaction = await getDonationByOrderId(orderId);

    // Fallback jika helper belum mencakup pencarian fleksibel
    if (!transaction) {
      return statusJson(
        { success: false, message: "Transaksi tidak ditemukan di database." },
        { status: 404 }
      );
    }

    // Legacy order IDs were previously public. Without verified owner or
    // separate guest capability, return only stored status; no provider sync.
    if(!await authorizePaymentMutation(orderId)) return statusJson({success:true,status:transaction.status,transaction:{status:transaction.status}});
    const currentStatus = String(transaction.status || "").toLowerCase();
    const isAlreadySuccess = ["success", "paid", "settlement", "completed", "capture"].includes(currentStatus);

    // Jika status masih pending dan memiliki ID Casaku, sinkronkan langsung secara instan (real-time polling)
    if (!isAlreadySuccess && (transaction.casakuTransactionId || transaction.transactionId)) {
      try {
        const syncResult = await verifyAndSyncCasakuTransaction(transaction);
        
        // Ambil data terbaru setelah disinkronkan ke database/Sanity/Supabase
        const updatedTransaction = await getDonationByOrderId(orderId);
        
        if (updatedTransaction) {
          transaction = updatedTransaction;
        }

        return statusJson({
          success: true,
          status: transaction.status || syncResult.status,
          transaction: { status: transaction.status || syncResult.status },
        });
      } catch (err) {
        console.error("[STATUS POLLER] Gagal verifikasi instan ke Casaku:", err);
      }
    }

    return statusJson({
      success: true,
      status: transaction.status,
      transaction: { status: transaction.status },
    });
  } catch (error) {
    const message = "Terjadi kesalahan internal pada server.";
    console.error("[STATUS API ERROR]", error);
    
    return statusJson(
      { success: false, message },
      { status: 500 }
    );
  }
}
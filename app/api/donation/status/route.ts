import { NextRequest, NextResponse } from "next/server";
import {
  getDonationByOrderId,
  verifyAndSyncCasakuTransaction,
} from "@/lib/payments/casaku-settlement";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const orderId = searchParams.get("orderId") || searchParams.get("order_id");

    if (!orderId) {
      return NextResponse.json(
        { success: false, message: "Order ID tidak ditemukan." },
        { status: 400 }
      );
    }

    // Ambil data transaksi berdasarkan orderId
    let transaction = await getDonationByOrderId(orderId);

    // Fallback jika helper belum mencakup pencarian fleksibel
    if (!transaction) {
      return NextResponse.json(
        { success: false, message: "Transaksi tidak ditemukan di database." },
        { status: 404 }
      );
    }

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

        return NextResponse.json({
          success: true,
          status: transaction.status || syncResult.status,
          transaction: { status: transaction.status || syncResult.status },
        });
      } catch (err) {
        console.error("[STATUS POLLER] Gagal verifikasi instan ke Casaku:", err);
      }
    }

    return NextResponse.json({
      success: true,
      status: transaction.status,
      transaction: { status: transaction.status },
    });
  } catch (error) {
    const message = "Terjadi kesalahan internal pada server.";
    console.error("[STATUS API ERROR]", error);
    
    return NextResponse.json(
      { success: false, message },
      { status: 500 }
    );
  }
}
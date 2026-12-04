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
    const orderId = searchParams.get("orderId");

    if (!orderId) {
      return NextResponse.json(
        { success: false, message: "Order ID tidak ditemukan." },
        { status: 400 }
      );
    }

    // Ambil data transaksi berdasarkan orderId
    const transaction = await getDonationByOrderId(orderId);

    if (!transaction) {
      return NextResponse.json(
        { success: false, message: "Transaksi tidak ditemukan." },
        { status: 404 }
      );
    }

    // Jika status masih pending dan memiliki ID Casaku, sinkronkan langsung secara instan (real-time polling)
    if (transaction.status === "pending" && (transaction.casakuTransactionId || transaction.transactionId)) {
      try {
        const syncResult = await verifyAndSyncCasakuTransaction(transaction);
        
        // Ambil data terbaru setelah disinkronkan
        const updatedTransaction = await getDonationByOrderId(orderId);
        
        return NextResponse.json({
          success: true,
          status: updatedTransaction?.status || syncResult.status,
          transaction: updatedTransaction || transaction,
        });
      } catch (err) {
        console.error("[STATUS POLLER] Gagal verifikasi ke Casaku:", err);
      }
    }

    return NextResponse.json({
      success: true,
      status: transaction.status,
      transaction,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Terjadi kesalahan.";
    return NextResponse.json(
      { success: false, message },
      { status: 500 }
    );
  }
}
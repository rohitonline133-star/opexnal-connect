package com.opexnal.smsbridge

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.IBinder
import android.telephony.SmsManager
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class OtpBridgeService : Service() {
    @Volatile private var running = false
    private var worker: Thread? = null

    override fun onCreate() {
        super.onCreate()
        val channelId = "opexnal_otp_bridge"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(channelId, "Opexnal OTP Bridge", NotificationManager.IMPORTANCE_LOW)
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
        val notification = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, channelId)
        } else {
            @Suppress("DEPRECATION") Notification.Builder(this)
        }.setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle("Opexnal OTP Bridge is active")
            .setContentText("Waiting for account verification messages.")
            .setOngoing(true)
            .build()
        startForeground(4103, notification)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val baseUrl = intent?.getStringExtra("baseUrl") ?: return START_NOT_STICKY
        val token = intent.getStringExtra("deviceToken") ?: return START_NOT_STICKY
        if (checkSelfPermission(Manifest.permission.SEND_SMS) != PackageManager.PERMISSION_GRANTED) {
            stopSelf()
            return START_NOT_STICKY
        }
        if (!running) {
            running = true
            worker = Thread { poll(baseUrl.trimEnd('/'), token) }.also { it.start() }
        }
        return START_STICKY
    }

    private fun post(baseUrl: String, path: String, token: String, body: JSONObject): JSONObject {
        val connection = (URL(baseUrl + path).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 12000
            readTimeout = 12000
            doOutput = true
            setRequestProperty("Accept", "application/json")
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("Authorization", "Bearer $token")
        }
        connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
        val code = connection.responseCode
        val stream = if (code in 200..299) connection.inputStream else connection.errorStream
        val content = stream.bufferedReader().use { it.readText() }
        if (code !in 200..299) throw IllegalStateException("Bridge API HTTP $code")
        return JSONObject(content)
    }

    private fun poll(baseUrl: String, token: String) {
        while (running) {
            try {
                val job = post(baseUrl, "/api/v1/sms-bridge/jobs/claim", token, JSONObject()).optJSONObject("job")
                if (job != null) {
                    val id = job.optString("id")
                    val destination = job.optString("destination")
                    val message = job.optString("message")
                    val validDestination = Regex("^\\+[1-9]\\d{7,14}$").matches(destination)
                    val validMessage = Regex("^Your Opexnal verification code is \\d{6}\\. It expires in 5 minutes\\. Do not share this code\\.$").matches(message)
                    if (validDestination && validMessage && checkSelfPermission(Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED) {
                        SmsManager.getDefault().sendTextMessage(destination, null, message, null, null)
                        post(baseUrl, "/api/v1/sms-bridge/jobs/$id/ack", token, JSONObject().put("status", "sent"))
                    } else {
                        post(baseUrl, "/api/v1/sms-bridge/jobs/$id/ack", token, JSONObject().put("status", "failed"))
                    }
                }
            } catch (_: Exception) {
                // Keep the foreground service alive and retry; never log OTP content.
            }
            try { Thread.sleep(8000) } catch (_: InterruptedException) { break }
        }
    }

    override fun onDestroy() {
        running = false
        worker?.interrupt()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}

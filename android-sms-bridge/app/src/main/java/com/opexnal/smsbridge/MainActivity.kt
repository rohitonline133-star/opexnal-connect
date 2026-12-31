package com.opexnal.smsbridge

import android.Manifest
import android.app.Activity
import android.content.pm.PackageManager
import android.os.Bundle
import android.telephony.SmsManager
import android.view.Gravity
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.app.ActivityCompat
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.atomic.AtomicBoolean

class MainActivity : Activity() {
    private lateinit var baseUrl: EditText
    private lateinit var enrollment: EditText
    private lateinit var deviceName: EditText
    private lateinit var status: TextView
    private val polling = AtomicBoolean(false)
    private var pollThread: Thread? = null
    private val prefs by lazy { getSharedPreferences("bridge", MODE_PRIVATE) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(28, 36, 28, 24)
        }
        fun field(hint: String, value: String = "") = EditText(this).apply {
            this.hint = hint
            setText(value)
            singleLine = true
        }
        baseUrl = field("Render API URL (https://your-service.onrender.com)", prefs.getString("baseUrl", "") ?: "")
        enrollment = field("One-time enrollment secret")
        deviceName = field("This phone", "Opexnal Android phone")
        status = TextView(this).apply { text = "Not paired. Enter your Render API URL and enrollment secret."; textSize = 15f; setPadding(0, 20, 0, 20) }
        root.addView(TextView(this).apply { text = "Opexnal SMS Bridge"; textSize = 23f })
        root.addView(baseUrl); root.addView(deviceName); root.addView(enrollment)
        root.addView(Button(this).apply { text = "Pair this phone"; setOnClickListener { pairDevice() } })
        root.addView(Button(this).apply { text = "Grant SMS permission"; setOnClickListener { requestSmsPermission() } })
        root.addView(Button(this).apply { text = "Start OTP service"; setOnClickListener { startPolling() } })
        root.addView(Button(this).apply { text = "Stop service"; setOnClickListener { stopPolling() } })
        root.addView(status)
        setContentView(root)
        if (prefs.getString("deviceToken", null) != null) status.text = "Paired. Grant SMS permission and start the OTP service."
    }

    private fun api(path: String, token: String? = null, body: JSONObject? = null): JSONObject {
        val base = baseUrl.text.toString().trim().trimEnd('/')
        require(base.startsWith("https://")) { "Use a secure HTTPS Render URL." }
        val connection = (URL(base + path).openConnection() as HttpURLConnection).apply {
            requestMethod = if (body == null) "GET" else "POST"
            connectTimeout = 12000
            readTimeout = 12000
            setRequestProperty("Accept", "application/json")
            if (body != null) { doOutput = true; setRequestProperty("Content-Type", "application/json") }
            if (token != null) setRequestProperty("Authorization", "Bearer $token")
        }
        if (body != null) connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
        val stream = if (connection.responseCode in 200..299) connection.inputStream else connection.errorStream
        val response = stream.bufferedReader().use { it.readText() }
        if (connection.responseCode !in 200..299) throw IllegalStateException("API error: $response")
        return JSONObject(response)
    }

    private fun pairDevice() {
        Thread {
            try {
                val result = api("/api/v1/sms-bridge/pair", body = JSONObject()
                    .put("enrollmentSecret", enrollment.text.toString())
                    .put("deviceName", deviceName.text.toString()))
                prefs.edit().putString("baseUrl", baseUrl.text.toString().trim().trimEnd('/'))
                    .putString("deviceToken", result.getString("deviceToken")).apply()
                runOnUiThread { enrollment.text.clear(); status.text = "Paired securely. Grant SMS permission, then start OTP service." }
            } catch (e: Exception) { runOnUiThread { status.text = "Pairing failed: ${e.message}" } }
        }.start()
    }

    private fun requestSmsPermission() {
        if (checkSelfPermission(Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED) {
            status.text = "SMS permission granted."
        } else {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.SEND_SMS), 4102)
        }
    }

    private fun startPolling() {
        val token = prefs.getString("deviceToken", null)
        if (token == null) { status.text = "Pair this phone first."; return }
        if (checkSelfPermission(Manifest.permission.SEND_SMS) != PackageManager.PERMISSION_GRANTED) {
            requestSmsPermission(); return
        }
        if (!polling.compareAndSet(false, true)) return
        status.text = "OTP service running while this app stays open."
        pollThread = Thread {
            while (polling.get()) {
                try {
                    val response = api("/api/v1/sms-bridge/jobs/claim", token, JSONObject())
                    val job = response.optJSONObject("job")
                    if (job != null) {
                        val destination = job.optString("destination")
                        val message = job.optString("message")
                        val allowedMessage = Regex("^Your Opexnal verification code is \\d{6}\\. It expires in 5 minutes\\. Do not share this code\\.$")
                        if (!Regex("^\\+[1-9]\\d{7,14}$").matches(destination) || !allowedMessage.matches(message)) {
                            api("/api/v1/sms-bridge/jobs/${job.getString("id")}/ack", token, JSONObject().put("status", "failed"))
                        } else {
                            SmsManager.getDefault().sendTextMessage(destination, null, message, null, null)
                            api("/api/v1/sms-bridge/jobs/${job.getString("id")}/ack", token, JSONObject().put("status", "sent"))
                            runOnUiThread { status.text = "OTP SMS submitted to carrier for ${destination}." }
                        }
                    }
                } catch (e: Exception) {
                    runOnUiThread { status.text = "Bridge waiting/retrying: ${e.message}" }
                }
                try { Thread.sleep(8000) } catch (_: InterruptedException) { break }
            }
        }.also { it.start() }
    }

    private fun stopPolling() {
        polling.set(false)
        pollThread?.interrupt()
        status.text = "OTP service stopped."
    }

    override fun onDestroy() {
        stopPolling()
        super.onDestroy()
    }
}

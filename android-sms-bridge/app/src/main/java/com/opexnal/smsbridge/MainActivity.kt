package com.opexnal.smsbridge

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class MainActivity : Activity() {
    private lateinit var baseUrl: EditText
    private lateinit var enrollment: EditText
    private lateinit var deviceName: EditText
    private lateinit var status: TextView
    private val prefs by lazy {
        val masterKey = MasterKey.Builder(this).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build()
        EncryptedSharedPreferences.create(
            this, "bridge_secure", masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
        )
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(28, 36, 28, 24)
        }
        fun field(hintText: String, value: String = "") = EditText(this).apply {
            hint = hintText
            setText(value)
            setSingleLine(true)
        }
        baseUrl = field("Render API URL (https://your-service.onrender.com)", prefs.getString("baseUrl", "") ?: "")
        enrollment = field("One-time enrollment secret")
        deviceName = field("This phone", "Opexnal Android phone")
        status = TextView(this).apply {
            text = "Not paired. Enter your HTTPS Render API URL and enrollment secret."
            textSize = 15f
            setPadding(0, 20, 0, 20)
        }
        root.addView(TextView(this).apply { text = "Opexnal SMS Bridge"; textSize = 23f })
        root.addView(baseUrl); root.addView(deviceName); root.addView(enrollment)
        root.addView(Button(this).apply { text = "Pair this phone"; setOnClickListener { pairDevice() } })
        root.addView(Button(this).apply { text = "Grant SMS permission"; setOnClickListener { requestSmsPermission() } })
        root.addView(Button(this).apply { text = "Start OTP service"; setOnClickListener { startOtpService() } })
        root.addView(Button(this).apply { text = "Stop service"; setOnClickListener { stopOtpService() } })
        root.addView(status)
        setContentView(root)
        if (prefs.getString("deviceToken", null) != null) status.text = "Paired. Grant SMS permission, then start OTP service."
    }

    private fun api(path: String, body: JSONObject): JSONObject {
        val base = baseUrl.text.toString().trim().trimEnd('/')
        require(base.startsWith("https://")) { "Use a secure HTTPS Render URL." }
        val connection = (URL(base + path).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 12000
            readTimeout = 12000
            doOutput = true
            setRequestProperty("Accept", "application/json")
            setRequestProperty("Content-Type", "application/json")
        }
        connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
        val code = connection.responseCode
        val stream = if (code in 200..299) connection.inputStream else connection.errorStream
        val response = stream.bufferedReader().use { it.readText() }
        if (code !in 200..299) throw IllegalStateException("API error HTTP $code: $response")
        return JSONObject(response)
    }

    private fun pairDevice() {
        val base = baseUrl.text.toString().trim().trimEnd('/')
        val secret = enrollment.text.toString()
        val name = deviceName.text.toString()
        Thread {
            try {
                require(base.startsWith("https://")) { "Use a secure HTTPS Render URL." }
                val connection = (URL(base + "/api/v1/sms-bridge/pair").openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"; connectTimeout = 12000; readTimeout = 12000; doOutput = true
                    setRequestProperty("Content-Type", "application/json")
                    setRequestProperty("Accept", "application/json")
                }
                val body = JSONObject().put("enrollmentSecret", secret).put("deviceName", name)
                connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
                val code = connection.responseCode
                val stream = if (code in 200..299) connection.inputStream else connection.errorStream
                val response = stream.bufferedReader().use { it.readText() }
                if (code !in 200..299) throw IllegalStateException("Pairing API HTTP $code")
                val token = JSONObject(response).getString("deviceToken")
                prefs.edit().putString("baseUrl", base).putString("deviceToken", token).apply()
                runOnUiThread { enrollment.text.clear(); baseUrl.setText(base); status.text = "Paired. Grant SMS permission, then start OTP service." }
            } catch (e: Exception) {
                runOnUiThread { status.text = "Pairing failed: ${e.message}" }
            }
        }.start()
    }

    private fun requestSmsPermission() {
        if (checkSelfPermission(Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED) {
            status.text = "SMS permission granted."
        } else {
            requestPermissions(arrayOf(Manifest.permission.SEND_SMS), 4102)
        }
    }

    private fun startOtpService() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf("android.permission.POST_NOTIFICATIONS"), 4104)
            status.text = "Allow notifications, then tap Start OTP service again."
            return
        }
        val token = prefs.getString("deviceToken", null)
        val base = prefs.getString("baseUrl", null)
        if (token == null || base == null) { status.text = "Pair this phone first."; return }
        if (checkSelfPermission(Manifest.permission.SEND_SMS) != PackageManager.PERMISSION_GRANTED) {
            requestSmsPermission(); return
        }
        val service = Intent(this, OtpBridgeService::class.java)
            .putExtra("baseUrl", base)
            .putExtra("deviceToken", token)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(service) else startService(service)
        status.text = "Foreground OTP service started. Keep its notification enabled."
    }

    private fun stopOtpService() {
        stopService(Intent(this, OtpBridgeService::class.java))
        status.text = "OTP service stopped."
    }
}

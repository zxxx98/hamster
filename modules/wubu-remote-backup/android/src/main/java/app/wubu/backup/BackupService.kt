package app.wubu.backup

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import okhttp3.Call
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okio.BufferedSink
import okio.source
import java.io.File
import java.io.IOException
import java.io.InterruptedIOException
import java.util.concurrent.ExecutionException
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

class BackupService : Service() {
  private val worker = Executors.newSingleThreadExecutor()
  private val client = OkHttpClient.Builder()
    .followRedirects(false)
    .retryOnConnectionFailure(false)
    .connectTimeout(15, TimeUnit.SECONDS)
    .readTimeout(30, TimeUnit.SECONDS)
    .writeTimeout(30, TimeUnit.SECONDS)
    .callTimeout(15, TimeUnit.MINUTES)
    .build()
  private var job: BackupJob? = null
  @Volatile private var currentCall: Call? = null
  @Volatile private var stopped = false
  private val notifications get() = getSystemService(NotificationManager::class.java)

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val next = BackupState.active
    if (next == null) {
      stopSelf(startId)
      return START_NOT_STICKY
    }
    if (job === next) return START_NOT_STICKY
    job = next
    try {
      if (Build.VERSION.SDK_INT >= 26) {
        notifications.createNotificationChannel(NotificationChannel(CHANNEL, "远端备份", NotificationManager.IMPORTANCE_LOW))
      }
      val notification = notification("正在打包备份…", progress = -1)
      if (Build.VERSION.SDK_INT >= 29) {
        startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
      } else {
        startForeground(NOTIFICATION_ID, notification)
      }
    } catch (_: RuntimeException) {
      BackupState.finish(applicationContext, next, "无法启动后台备份，请重新打开屋簿后重试")
      stopSelf(startId)
      return START_NOT_STICKY
    }
    worker.execute { runBackup(next, startId) }
    return START_NOT_STICKY
  }

  private fun runBackup(job: BackupJob, startId: Int) {
    val error = try {
      val options = job.upload.get(90, TimeUnit.SECONDS)
      val file = pack(job, options)
      upload(job, file, options)
      null
    } catch (failure: BackupFailure) {
      failure.message
    } catch (failure: ExecutionException) {
      (failure.cause as? BackupFailure)?.message ?: "无法读取本机备份数据，请重试"
    } catch (_: TimeoutException) {
      "读取本机备份数据超时，请重试"
    } catch (_: IOException) {
      if (stopped) "后台备份已中断，请重试" else "无法生成备份文件，请检查设备存储空间"
    } catch (_: Exception) {
      "后台备份已中断，请重试"
    }

    // Finish on the main thread so the next job owns the notification as soon as it starts.
    Handler(mainLooper).post {
      stopForeground(STOP_FOREGROUND_REMOVE)
      BackupState.finish(applicationContext, job, error)
      val result = error ?: if (job.missingImages > 0) {
        "已备份，${job.missingImages} 张本机图片缺失"
      } else {
        "备份完成"
      }
      showNotification(result, finished = true, failed = error != null)
      stopSelf(startId)
    }
  }

  private fun pack(job: BackupJob, options: BackupUploadOptions): File {
    val target = File(job.directory, job.filename)
    val imgDir = Uri.parse(options.assetDirectory).path.orEmpty()
    val idPattern = Regex("[0-9a-f]{64}")
    if (!job.snapshot.isFile) throw BackupFailure("无法读取本机备份数据，请重试")
    var uncompressed = job.snapshot.length()
    var imageBytes = 0L
    ZipOutputStream(target.outputStream().buffered()).use { zip ->
      zip.setLevel(6)
      addEntry(zip, job.snapshot, "backup.json")
      zip.setLevel(0)
      for (id in options.assetIds) {
        if (stopped) throw InterruptedIOException()
        require(idPattern.matches(id))
        val image = File(imgDir, "$id.jpg")
        val size = image.length()
        if (imgDir.isEmpty() || !image.isFile || size <= 0) {
          job.missingImages++
          continue
        }
        uncompressed += size
        imageBytes += size
        if (size > options.maxAssetBytes || uncompressed > options.maxTotalBytes || imageBytes >= options.maxZipBytes) {
          throw BackupFailure("备份图片超过可恢复的大小上限")
        }
        addEntry(zip, image, "images/$id.jpg")
      }
    }
    if (target.length() > options.maxZipBytes) {
      throw BackupFailure("备份压缩包超过可恢复的大小上限（50 MB）")
    }
    return target
  }

  private fun addEntry(zip: ZipOutputStream, file: File, name: String) {
    zip.putNextEntry(ZipEntry(name))
    file.inputStream().use { it.copyTo(zip) }
    zip.closeEntry()
  }

  private fun upload(job: BackupJob, file: File, options: BackupUploadOptions) {
    val total = file.length()
    val body = object : RequestBody() {
      override fun contentType() = "application/zip".toMediaType()
      override fun contentLength() = total

      override fun writeTo(sink: BufferedSink) {
        file.source().use { source ->
          var bytes = 0L
          while (bytes < total) {
            val read = source.read(sink.buffer, 64 * 1024L)
            if (read < 0) throw IOException("Unexpected end of backup")
            sink.emitCompleteSegments()
            bytes += read
            val percent = (100 * bytes / total).toInt()
            if (percent != job.percent) updateProgress(job, percent)
          }
        }
      }
    }

    val request = Request.Builder().url(options.url).put(body).apply {
      for ((name, value) in options.headers) header(name, value)
    }.build()
    if (!request.url.isHttps) throw BackupFailure("备份需要 HTTPS 地址")

    for (attempt in 0..2) {
      if (stopped) throw InterruptedIOException()
      updateProgress(job, 0)
      val call = client.newCall(request)
      currentCall = call
      try {
        call.execute().use { response ->
          if (response.isSuccessful) return
          val code = response.code
          val retryable = code == 408 || code == 429 || code in 500..599
          if (!retryable || attempt == 2) throw BackupFailure(httpFailure(code))
        }
      } catch (_: IOException) {
        if (stopped) throw InterruptedIOException()
        if (attempt == 2) throw BackupFailure("上传连接中断，请检查网络后重试")
      } finally {
        currentCall = null
      }
      job.phase = "retrying"
      showNotification("连接中断，正在重试…", progress = -1)
      Thread.sleep(if (attempt == 0) 2_000L else 8_000L)
    }
  }

  private fun httpFailure(code: Int) = when (code) {
    in 300..399 -> "备份地址发生跳转（HTTP $code），请填写最终目录地址"
    401, 403 -> "远端拒绝上传（HTTP $code），请检查备份凭据和写入权限"
    404, 409 -> "远端备份目录不可用（HTTP $code），请检查目录或存储桶"
    else -> "远端备份失败（HTTP $code），请检查远端服务后重试"
  }

  private fun updateProgress(job: BackupJob, percent: Int) {
    job.phase = "uploading"
    job.percent = percent
    if (percent % 2 == 0 || percent == 100) {
      showNotification("正在上传 $percent%", progress = percent)
    }
  }

  private fun showNotification(text: String, progress: Int? = null, finished: Boolean = false, failed: Boolean = false) {
    try {
      notifications.notify(NOTIFICATION_ID, notification(text, progress, finished, failed))
    } catch (_: SecurityException) {
      // Progress remains available inside the app when notifications are disabled.
    }
  }

  private fun notification(text: String, progress: Int?, finished: Boolean = false, failed: Boolean = false): Notification {
    val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CHANNEL) else Notification.Builder(this)
    val launch = packageManager.getLaunchIntentForPackage(packageName)
    if (launch != null) {
      builder.setContentIntent(PendingIntent.getActivity(this, 0, launch, PendingIntent.FLAG_IMMUTABLE))
    }
    return builder.setContentTitle("屋簿远端备份")
      .setContentText(text)
      .setSmallIcon(if (failed) android.R.drawable.stat_notify_error else if (finished) android.R.drawable.stat_sys_upload_done else android.R.drawable.stat_sys_upload)
      .setOnlyAlertOnce(true)
      .setOngoing(!finished)
      .setAutoCancel(finished)
      .setVisibility(Notification.VISIBILITY_PRIVATE)
      .apply {
        if (progress != null) setProgress(100, progress.coerceAtLeast(0), progress < 0)
        if (!finished && Build.VERSION.SDK_INT >= 31) {
          setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
        }
      }
      .build()
  }

  override fun onTimeout(startId: Int, fgsType: Int) {
    stopped = true
    currentCall?.cancel()
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf(startId)
  }

  override fun onDestroy() {
    stopped = true
    currentCall?.cancel()
    worker.shutdownNow()
    super.onDestroy()
  }

  private companion object {
    const val CHANNEL = "remote-backup"
    const val NOTIFICATION_ID = 52131
  }
}

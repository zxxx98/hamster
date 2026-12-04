package app.wubu.backup

import android.content.Context
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID
import java.util.concurrent.CompletableFuture

internal class BackupFailure(message: String) : Exception(message)

internal class BackupJob(val filename: String, val directory: File) {
  val snapshot = File(directory, "backup.json")
  val upload = CompletableFuture<BackupUploadOptions>()
  @Volatile var phase = "packing"
  @Volatile var percent = 0
  @Volatile var missingImages = 0
}

internal object BackupState {
  @Volatile var active: BackupJob? = null
    private set

  private fun prefs(context: Context) = context.getSharedPreferences("wubu.remote-backup", Context.MODE_PRIVATE)
  private fun storage(context: Context) = File(context.noBackupFilesDir, "remote-backup")
  private fun today() = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

  fun find(filename: String) = active?.takeIf { it.filename == filename }

  @Synchronized
  fun reserve(context: Context, baseFilename: String, day: String, automatic: Boolean): BackupJob? {
    if (active != null) return null
    recover(context)
    val prefs = prefs(context)
    if (automatic && (prefs.getString("lastAutoDay", "") == day || prefs.getString("lastSuccessDay", "") == day)) {
      return null
    }
    require(baseFilename.matches(Regex("wubu-backup-\\d{4}-\\d{2}-\\d{2}-\\d{6}\\.zip")))
    val filename = "${baseFilename.removeSuffix(".zip")}-${UUID.randomUUID().toString().replace("-", "").take(16)}.zip"
    val folder = File(storage(context), filename)
    val edit = prefs.edit().putString("filename", filename).remove("error").remove("missingImages")
    if (automatic) edit.putString("lastAutoDay", day)
    if (!folder.mkdirs()) {
      edit.putString("phase", "failed").putString("error", "无法保存备份，请检查设备存储空间").apply()
      return null
    }
    edit.putString("phase", "packing").apply()
    return BackupJob(filename, folder).also { active = it }
  }

  @Synchronized
  fun finish(context: Context, job: BackupJob, error: String?) {
    if (active !== job) return
    val edit = prefs(context).edit()
    if (error == null) {
      edit.putString("phase", "success").remove("error")
        .putInt("missingImages", job.missingImages)
        .putString("lastSuccessFilename", job.filename)
        .putString("lastSuccessDay", today())
        .putLong("lastSuccessAt", System.currentTimeMillis())
    } else {
      edit.putString("phase", "failed").putString("error", error)
    }
    edit.apply()
    synchronized(job) { job.directory.deleteRecursively() }
    active = null
  }

  @Synchronized
  fun status(context: Context): Map<String, Any> {
    recover(context)
    val prefs = prefs(context)
    val job = active
    return buildMap {
      put("phase", job?.phase ?: prefs.getString("phase", "idle")!!)
      prefs.getString("filename", null)?.let { put("filename", it) }
      prefs.getString("error", null)?.let { put("error", it) }
      prefs.getString("lastSuccessFilename", null)?.let { put("lastSuccessFilename", it) }
      put("lastSuccessAt", prefs.getLong("lastSuccessAt", 0L).toDouble())
      put("missingImages", job?.missingImages ?: prefs.getInt("missingImages", 0))
      put("percent", job?.percent ?: 0)
    }
  }

  private fun recover(context: Context) {
    if (active != null) return
    val prefs = prefs(context)
    if (prefs.getString("phase", "") == "packing") {
      storage(context).deleteRecursively()
      prefs.edit().putString("phase", "failed")
        .putString("error", "上次备份已中断，请重新备份").apply()
    }
  }
}

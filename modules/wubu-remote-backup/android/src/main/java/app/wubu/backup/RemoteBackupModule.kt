package app.wubu.backup

import android.content.Context
import android.content.Intent
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

class BackupUploadOptions : Record {
  @Field val url: String = ""
  @Field val headers: Map<String, String> = emptyMap()
  @Field val assetDirectory: String = ""
  @Field val assetIds: List<String> = emptyList()
  @Field val maxZipBytes: Int = 0
  @Field val maxAssetBytes: Int = 0
  @Field val maxTotalBytes: Int = 0
}

class RemoteBackupModule : Module() {
  private val context get(): Context = checkNotNull(appContext.reactContext).applicationContext

  override fun definition() = ModuleDefinition {
    Name("WubuRemoteBackup")

    AsyncFunction("beginBackup") { baseFilename: String, day: String, automatic: Boolean ->
      val app = context
      val job = BackupState.reserve(app, baseFilename, day, automatic)
      if (job != null) {
        val intent = Intent(app, BackupService::class.java)
        try {
          if (Build.VERSION.SDK_INT >= 26) app.startForegroundService(intent)
          else app.startService(intent)
        } catch (_: RuntimeException) {
          BackupState.finish(app, job, "无法启动后台备份，请在应用打开时重试")
        }
      }
      job?.filename
    }

    AsyncFunction("appendSnapshot") { filename: String, chunk: String, maxBytes: Int ->
      val job = BackupState.find(filename) ?: throw BackupFailure("备份已中断，请重试")
      synchronized(job) {
        if (job.upload.isDone) throw BackupFailure("备份已中断，请重试")
        val bytes = chunk.toByteArray(Charsets.UTF_8)
        if (job.snapshot.length() + bytes.size > maxBytes) {
          throw BackupFailure("备份数据超过可恢复的大小上限")
        }
        try {
          job.snapshot.appendBytes(bytes)
        } catch (_: java.io.IOException) {
          throw BackupFailure("无法保存备份，请检查设备存储空间")
        }
      }
    }

    AsyncFunction("uploadBackup") { filename: String, options: BackupUploadOptions ->
      BackupState.find(filename)?.upload?.complete(options)
      Unit
    }

    AsyncFunction("failBackup") { filename: String, error: String ->
      BackupState.find(filename)?.upload?.completeExceptionally(BackupFailure(error))
      Unit
    }

    AsyncFunction("getStatus") { BackupState.status(context) }
  }
}

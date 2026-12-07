import ExpoModulesCore
import UIKit

struct BackupUploadOptions: Record {
  @Field var url: String = ""
  @Field var headers: [String: String] = [:]
  @Field var assetDirectory: String = ""
  @Field var assetIds: [String] = []
  @Field var maxZipBytes: Int = 0
  @Field var maxAssetBytes: Int = 0
  @Field var maxTotalBytes: Int = 0
}

public final class RemoteBackupModule: Module {
  public func definition() -> ModuleDefinition {
    Name("WubuRemoteBackup")

    AsyncFunction("beginBackup") { (filename: String, day: String, automatic: Bool, promise: Promise) in
      BackupSession.shared.prepare {
        do {
          promise.resolve(try BackupSession.shared.begin(filename: filename, day: day, automatic: automatic))
        } catch {
          promise.reject(error)
        }
      }
    }

    AsyncFunction("appendSnapshot") { (filename: String, chunk: String, maxBytes: Int) in
      try BackupSession.shared.append(filename: filename, chunk: chunk, maxBytes: maxBytes)
    }

    AsyncFunction("uploadBackup") { (filename: String, options: BackupUploadOptions) in
      BackupSession.shared.packAndUpload(filename: filename, options: options)
    }

    AsyncFunction("failBackup") { (filename: String, error: String) in
      BackupSession.shared.failPacking(filename: filename, error: error)
    }

    AsyncFunction("getStatus") { (promise: Promise) in
      BackupSession.shared.prepare { promise.resolve(BackupSession.shared.status) }
    }
  }
}

public final class BackupSessionSubscriber: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    handleEventsForBackgroundURLSession identifier: String,
    completionHandler: @escaping () -> Void
  ) {
    if identifier == BackupSession.identifier {
      BackupSession.shared.connectBackgroundEvents(completionHandler)
    } else {
      completionHandler()
    }
  }
}

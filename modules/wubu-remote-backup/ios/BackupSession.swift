import ExpoModulesCore
import Foundation
import UIKit
import ZIPFoundation

private struct BackupFailure: LocalizedError {
  let errorDescription: String?
  init(_ message: String) { errorDescription = message }
}

final class BackupSession: NSObject, URLSessionDataDelegate {
  static let shared = BackupSession()
  static let identifier = "app.wubu.remote-backup.upload"
  private static let interrupted = "上次备份已中断，请重新备份"

  private let stateQueue = DispatchQueue(label: "app.wubu.backup.state")
  private let packQueue = DispatchQueue(label: "app.wubu.backup.pack", qos: .utility)
  private let settings = UserDefaults.standard
  private let statusKey = "wubu.remote-backup.status"
  private let autoDayKey = "wubu.remote-backup.auto-day"
  private var current: [String: Any] = [:]
  private var didRecover = false
  private var recoveryCallbacks: [@MainActor () -> Void] = []
  private var completionHandler: (() -> Void)?
  private var packingTask = UIBackgroundTaskIdentifier.invalid
  private var packingFilename: String?

  private lazy var session: URLSession = {
    let config = URLSessionConfiguration.background(withIdentifier: Self.identifier)
    config.sessionSendsLaunchEvents = true
    config.isDiscretionary = false
    config.httpShouldSetCookies = false
    config.urlCredentialStorage = nil
    config.timeoutIntervalForRequest = 30
    config.timeoutIntervalForResource = 45 * 60
    return URLSession(configuration: config, delegate: self, delegateQueue: nil)
  }()

  private override init() {
    super.init()
    current = settings.dictionary(forKey: statusKey) ?? ["phase": "idle"]
  }

  var status: [String: Any] { stateQueue.sync { current } }

  func prepare(_ callback: @escaping @MainActor () -> Void) {
    stateQueue.async {
      if self.didRecover {
        DispatchQueue.main.async { callback() }
        return
      }
      self.recoveryCallbacks.append(callback)
      guard self.recoveryCallbacks.count == 1 else { return }
      self.session.getAllTasks { tasks in
        self.stateQueue.async {
          if let filename = self.current["filename"] as? String, self.isActive(filename),
             !tasks.contains(where: { self.identity($0)?.filename == filename }) {
            self.finish(filename, error: Self.interrupted)
          }
          let callbacks = self.recoveryCallbacks
          self.recoveryCallbacks.removeAll()
          self.didRecover = true
          DispatchQueue.main.async { callbacks.forEach { $0() } }
        }
      }
    }
  }

  func connectBackgroundEvents(_ callback: @escaping () -> Void) {
    stateQueue.async {
      self.completionHandler = callback
      _ = self.session
    }
  }

  @MainActor
  func begin(filename: String, day: String, automatic: Bool) throws -> String? {
    let result = try stateQueue.sync { () throws -> String? in
      if let active = current["filename"] as? String, isActive(active) { return nil }
      if automatic && (settings.string(forKey: autoDayKey) == day || current["lastSuccessDay"] as? String == day) {
        return nil
      }
      let pattern = #"^wubu-backup-\d{4}-\d{2}-\d{2}-\d{6}\.zip$"#
      guard filename.range(of: pattern, options: .regularExpression) != nil else {
        throw BackupFailure("备份文件名无效")
      }
      let suffix = UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(16).lowercased()
      let name = "\(filename.dropLast(4))-\(suffix).zip"
      if automatic { settings.set(day, forKey: autoDayKey) }
      current["filename"] = name
      current["phase"] = "packing"
      current["error"] = nil
      current["percent"] = 0
      current["missingImages"] = 0
      do {
        let folder = try jobFolder(name, create: true)
        guard FileManager.default.createFile(atPath: folder.appendingPathComponent("backup.json").path, contents: nil) else {
          throw BackupFailure("无法创建备份文件")
        }
      } catch {
        finish(name, error: "无法保存备份，请检查设备存储空间")
        return nil
      }
      persist()
      return name
    }
    if let result {
      packingFilename = result
      packingTask = UIApplication.shared.beginBackgroundTask(withName: "屋簿备份打包") { [weak self] in
        self?.failPacking(filename: result, error: "后台打包已超时，请打开屋簿后重试")
        self?.endPacking(result)
      }
    }
    return result
  }

  func append(filename: String, chunk: String, maxBytes: Int) throws {
    try stateQueue.sync {
      guard isPacking(filename) else { throw BackupFailure("备份已中断，请重试") }
      let file = try jobFolder(filename).appendingPathComponent("backup.json")
      let bytes = Data(chunk.utf8)
      let handle = try FileHandle(forWritingTo: file)
      defer { try? handle.close() }
      guard try handle.seekToEnd() + UInt64(bytes.count) <= UInt64(maxBytes) else {
        throw BackupFailure("备份数据超过可恢复的大小上限")
      }
      try handle.write(contentsOf: bytes)
    }
  }

  func failPacking(filename: String, error: String) {
    stateQueue.async {
      if self.isPacking(filename) { self.finish(filename, error: error) }
    }
  }

  func packAndUpload(filename: String, options: BackupUploadOptions) {
    packQueue.async {
      do {
        let (file, missing) = try self.pack(filename, options: options)
        self.stateQueue.async {
          guard self.isPacking(filename) else { return }
          guard let url = URL(string: options.url), url.scheme == "https" else {
            self.finish(filename, error: "备份需要 HTTPS 地址")
            return
          }
          var request = URLRequest(url: url)
          request.httpMethod = "PUT"
          for (name, value) in options.headers {
            request.setValue(value, forHTTPHeaderField: name)
          }
          self.current["missingImages"] = missing
          self.startUpload(request, filename: filename, file: file, attempt: 0)
          DispatchQueue.main.async { self.endPacking(filename) }
        }
      } catch {
        self.failPacking(filename: filename, error: (error as? BackupFailure)?.errorDescription ?? "无法打包备份，请检查设备存储空间")
      }
    }
  }

  private func pack(_ filename: String, options: BackupUploadOptions) throws -> (URL, Int) {
    let folder = try jobFolder(filename)
    let manifest = folder.appendingPathComponent("backup.json")
    let target = folder.appendingPathComponent(filename)
    let archive = try Archive(url: target, accessMode: .create)
    try archive.addEntry(with: "backup.json", fileURL: manifest, compressionMethod: .deflate)
    var uncompressed = try manifest.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
    var imageBytes = 0
    var missing = 0
    let images = URL(string: options.assetDirectory)
    for id in options.assetIds {
      guard stateQueue.sync(execute: { isPacking(filename) }) else { throw BackupFailure("备份已中断，请重试") }
      guard id.range(of: #"^[0-9a-f]{64}$"#, options: .regularExpression) != nil else {
        throw BackupFailure("备份图片标识无效")
      }
      guard let image = images?.appendingPathComponent("\(id).jpg"), image.isFileURL,
            let size = try? image.resourceValues(forKeys: [.fileSizeKey]).fileSize, size > 0 else {
        missing += 1
        continue
      }
      imageBytes += size
      uncompressed += size
      guard size <= options.maxAssetBytes, imageBytes < options.maxZipBytes, uncompressed <= options.maxTotalBytes else {
        throw BackupFailure("备份图片超过可恢复的大小上限")
      }
      try archive.addEntry(with: "images/\(id).jpg", fileURL: image)
    }
    guard let size = try target.resourceValues(forKeys: [.fileSizeKey]).fileSize, size <= options.maxZipBytes else {
      throw BackupFailure("备份压缩包超过可恢复的大小上限（50 MB）")
    }
    return (target, missing)
  }

  private func startUpload(_ request: URLRequest, filename: String, file: URL, attempt: Int) {
    current["phase"] = attempt == 0 ? "uploading" : "retrying"
    current["percent"] = 0
    persist()
    let task = session.uploadTask(with: request, fromFile: file)
    task.taskDescription = "\(filename):\(attempt)"
    if attempt > 0 { task.earliestBeginDate = Date(timeIntervalSinceNow: attempt == 1 ? 2 : 8) }
    task.resume()
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didSendBodyData bytesSent: Int64,
                  totalBytesSent: Int64, totalBytesExpectedToSend: Int64) {
    guard let filename = identity(task)?.filename, totalBytesExpectedToSend > 0 else { return }
    stateQueue.async {
      guard self.isActive(filename) else { return }
      self.current["phase"] = "uploading"
      self.current["percent"] = min(100, Int(totalBytesSent * 100 / totalBytesExpectedToSend))
    }
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                  newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
    completionHandler(nil)
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
    guard let (filename, attempt) = identity(task) else { return }
    let code = (task.response as? HTTPURLResponse)?.statusCode ?? 0
    let original = task.originalRequest
    let originalURL = original?.url
    let responseURL = task.response?.url
    let redirected = responseURL != nil && responseURL != originalURL
    stateQueue.async {
      let succeeded = error == nil && !redirected && (200..<300).contains(code)
      let recoveredCompletion = succeeded && self.current["filename"] as? String == filename &&
        self.current["error"] as? String == Self.interrupted
      guard self.isActive(filename) || recoveredCompletion else { return }
      if redirected || (300..<400).contains(code) {
        self.finish(filename, error: "备份地址发生跳转，请填写最终目录地址")
      } else if succeeded {
        self.finish(filename, error: nil)
      } else if attempt < 2 && (error != nil || code == 408 || code == 429 || code >= 500),
                let original, let folder = try? self.jobFolder(filename) {
        self.startUpload(original, filename: filename, file: folder.appendingPathComponent(filename), attempt: attempt + 1)
      } else {
        self.finish(filename, error: self.httpFailure(code))
      }
    }
  }

  func urlSessionDidFinishEvents(forBackgroundURLSession session: URLSession) {
    stateQueue.async {
      if let handler = self.completionHandler { DispatchQueue.main.async(execute: handler) }
      self.completionHandler = nil
    }
  }

  private func identity(_ task: URLSessionTask) -> (filename: String, attempt: Int)? {
    guard let parts = task.taskDescription?.split(separator: ":"), parts.count == 2,
          let attempt = Int(parts[1]) else { return nil }
    return (String(parts[0]), attempt)
  }

  private func httpFailure(_ code: Int) -> String {
    switch code {
    case 0: return "上传连接中断，请检查网络后重试"
    case 401, 403: return "远端拒绝上传（HTTP \(code)），请检查备份凭据和写入权限"
    case 404, 409: return "远端备份目录不可用（HTTP \(code)），请检查目录或存储桶"
    default: return "远端备份失败（HTTP \(code)），请检查远端服务后重试"
    }
  }

  private func isPacking(_ filename: String) -> Bool {
    current["filename"] as? String == filename && current["phase"] as? String == "packing"
  }

  private func isActive(_ filename: String) -> Bool {
    guard current["filename"] as? String == filename, let phase = current["phase"] as? String else { return false }
    return ["packing", "uploading", "retrying"].contains(phase)
  }

  private func jobFolder(_ filename: String, create: Bool = false) throws -> URL {
    let manager = FileManager.default
    let support = try manager.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: create)
    var root = support.appendingPathComponent("WubuRemoteBackups", isDirectory: true)
    let folder = root.appendingPathComponent(filename, isDirectory: true)
    if create {
      try manager.createDirectory(at: folder, withIntermediateDirectories: true)
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try root.setResourceValues(values)
    }
    return folder
  }

  private func finish(_ filename: String, error: String?) {
    current["error"] = error
    current["phase"] = error == nil ? "success" : "failed"
    if error == nil {
      let now = Date()
      let formatter = DateFormatter()
      formatter.locale = Locale(identifier: "en_US_POSIX")
      formatter.dateFormat = "yyyy-MM-dd"
      current["lastSuccessDay"] = formatter.string(from: now)
      current["lastSuccessFilename"] = filename
      current["lastSuccessAt"] = now.timeIntervalSince1970 * 1_000
    }
    persist()
    if let folder = try? jobFolder(filename) { try? FileManager.default.removeItem(at: folder) }
    DispatchQueue.main.async { self.endPacking(filename) }
  }

  private func persist() { settings.set(current, forKey: statusKey) }

  @MainActor
  private func endPacking(_ filename: String) {
    guard packingFilename == filename else { return }
    if packingTask != .invalid { UIApplication.shared.endBackgroundTask(packingTask) }
    packingTask = .invalid
    packingFilename = nil
  }
}

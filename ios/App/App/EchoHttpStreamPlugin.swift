import Foundation
import Capacitor

/// Custom Capacitor Bridge ViewController that registers EchoHttpStreamPlugin at startup.
@objc(EchoBridgeViewController)
public class EchoBridgeViewController: CAPBridgeViewController {
    override public func capacitorDidLoad() {
        bridge?.registerPluginInstance(EchoHttpStreamPlugin())
    }
}

/// Zero-CORS Native iOS HTTP & Real-Time SSE Streaming Plugin backed by URLSessionDataDelegate.
@objc(EchoHttpStreamPlugin)
public class EchoHttpStreamPlugin: CAPPlugin, CAPBridgedPlugin, URLSessionDataDelegate {
    public let identifier = "EchoHttpStreamPlugin"
    public let jsName = "EchoHttpStream"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "request", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startStream", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "abortStream", returnType: CAPPluginReturnPromise),
    ]

    private let lock = NSLock()
    private var streamTasks: [String: URLSessionDataTask] = [:]
    private var taskToRequestId: [Int: String] = [:]
    private var taskStatus: [Int: Int] = [:]
    private var taskErrorBody: [Int: Data] = [:]
    private var streamSession: URLSession!

    override public func load() {
        let config = URLSessionConfiguration.default
        config.timeoutIntervalForRequest = 120
        config.timeoutIntervalForResource = 600
        self.streamSession = URLSession(configuration: config, delegate: self, delegateQueue: nil)
    }

    @objc func request(_ call: CAPPluginCall) {
        guard let urlStr = call.getString("url"), let url = URL(string: urlStr) else {
            call.reject("Invalid URL")
            return
        }

        let method = (call.getString("method") ?? "GET").uppercased()
        let headers = call.getObject("headers") as? [String: String] ?? [:]
        let body = call.getString("body")
        let responseType = call.getString("responseType") ?? "text"
        let timeoutMs = call.getDouble("timeoutMs") ?? 60000

        var req = URLRequest(url: url, timeoutInterval: max(5.0, timeoutMs / 1000.0))
        req.httpMethod = method
        for (k, v) in headers {
            req.setValue(v, forHTTPHeaderField: k)
        }
        if let body = body, method != "GET", method != "HEAD" {
            req.httpBody = body.data(using: .utf8)
        }

        let task = URLSession.shared.dataTask(with: req) { data, response, error in
            if let error = error {
                call.reject(error.localizedDescription)
                return
            }
            let httpRes = response as? HTTPURLResponse
            let status = httpRes?.statusCode ?? 0
            var outHeaders: [String: String] = [:]
            if let rawHeaders = httpRes?.allHeaderFields {
                for (k, v) in rawHeaders {
                    outHeaders[String(describing: k).lowercased()] = String(describing: v)
                }
            }
            let payloadData = data ?? Data()
            let encoded: String
            if responseType == "base64" {
                encoded = payloadData.base64EncodedString()
            } else {
                encoded = String(data: payloadData, encoding: .utf8) ?? ""
            }
            call.resolve([
                "status": status,
                "headers": outHeaders,
                "data": encoded,
            ])
        }
        task.resume()
    }

    @objc func startStream(_ call: CAPPluginCall) {
        guard
            let requestId = call.getString("requestId"),
            let urlStr = call.getString("url"),
            let url = URL(string: urlStr)
        else {
            call.reject("Missing requestId or valid url")
            return
        }

        let method = (call.getString("method") ?? "POST").uppercased()
        let headers = call.getObject("headers") as? [String: String] ?? [:]
        let body = call.getString("body")

        var req = URLRequest(url: url)
        req.httpMethod = method
        for (k, v) in headers {
            req.setValue(v, forHTTPHeaderField: k)
        }
        if let body = body, method != "GET", method != "HEAD" {
            req.httpBody = body.data(using: .utf8)
        }

        let task = streamSession.dataTask(with: req)
        lock.lock()
        streamTasks[requestId] = task
        taskToRequestId[task.taskIdentifier] = requestId
        taskStatus[task.taskIdentifier] = 200
        taskErrorBody[task.taskIdentifier] = Data()
        lock.unlock()

        task.resume()
        call.resolve(["status": 200])
    }

    @objc func abortStream(_ call: CAPPluginCall) {
        guard let requestId = call.getString("requestId") else {
            call.resolve()
            return
        }
        lock.lock()
        let task = streamTasks.removeValue(forKey: requestId)
        if let t = task {
            taskToRequestId.removeValue(forKey: t.taskIdentifier)
            taskStatus.removeValue(forKey: t.taskIdentifier)
            taskErrorBody.removeValue(forKey: t.taskIdentifier)
        }
        lock.unlock()
        task?.cancel()
        call.resolve()
    }

    // MARK: - URLSessionDataDelegate

    public func urlSession(
        _ session: URLSession,
        dataTask: URLSessionDataTask,
        didReceive response: URLResponse,
        completionHandler: @escaping (URLSession.ResponseDisposition) -> Void
    ) {
        if let http = response as? HTTPURLResponse {
            lock.lock()
            taskStatus[dataTask.taskIdentifier] = http.statusCode
            lock.unlock()
        }
        completionHandler(.allow)
    }

    public func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        lock.lock()
        let reqId = taskToRequestId[dataTask.taskIdentifier]
        let status = taskStatus[dataTask.taskIdentifier] ?? 200
        if status >= 400 {
            taskErrorBody[dataTask.taskIdentifier, default: Data()].append(data)
        }
        lock.unlock()

        guard let requestId = reqId else { return }
        if status >= 200 && status < 300 {
            if let chunk = String(data: data, encoding: .utf8), !chunk.isEmpty {
                notifyListeners("chunk", data: ["requestId": requestId, "data": chunk])
            }
        }
    }

    public func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        lock.lock()
        let reqId = taskToRequestId.removeValue(forKey: task.taskIdentifier)
        let status = taskStatus.removeValue(forKey: task.taskIdentifier) ?? 0
        let errBody = taskErrorBody.removeValue(forKey: task.taskIdentifier)
        if let r = reqId {
            streamTasks.removeValue(forKey: r)
        }
        lock.unlock()

        guard let requestId = reqId else { return }

        if let error = error {
            let nsErr = error as NSError
            if nsErr.code == NSURLErrorCancelled {
                return
            }
            notifyListeners("error", data: [
                "requestId": requestId,
                "status": status,
                "message": error.localizedDescription,
            ])
            return
        }

        if status >= 400 {
            let detail = errBody.flatMap { String(data: $0, encoding: .utf8) } ?? ""
            notifyListeners("error", data: [
                "requestId": requestId,
                "status": status,
                "message": "HTTP \(status) \(detail.prefix(240))",
            ])
        } else {
            notifyListeners("end", data: ["requestId": requestId, "status": status])
        }
    }
}

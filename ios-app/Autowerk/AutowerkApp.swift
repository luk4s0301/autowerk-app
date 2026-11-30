import SwiftUI

@main
public struct AutowerkApp: App {
    @State private var store = AutowerkStore()

    public init() {}

    public var body: some Scene {
        WindowGroup {
            ContentView()
                .environment(store)
        }
    }
}

import DeviceActivity

/// Wakes up at each change of a focus session (it starts, a break, it ends), even with GradePace closed.
class FocusMonitor: DeviceActivityMonitor {
    override func intervalDidStart(for activity: DeviceActivityName) {
        super.intervalDidStart(for: activity)
        FocusWall.refresh(running: activity)
    }

    override func intervalDidEnd(for activity: DeviceActivityName) {
        super.intervalDidEnd(for: activity)
        // Also called when a timer is taken away, so it must not set new ones.
        FocusWall.redraw()
    }
}

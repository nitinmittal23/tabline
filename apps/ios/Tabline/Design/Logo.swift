import SwiftUI

/// The Linked T, in the new monochrome style: two interlocking links and three ledger dots.
struct LogoMark: View {
    var size: CGFloat = 28
    var body: some View {
        Canvas { ctx, s in
            let u = s.width / 100
            let link = CGSize(width: 50 * u, height: 26 * u)
            let lw = 9 * u
            let left = Path(roundedRect: CGRect(x: 6 * u, y: 14 * u, width: link.width, height: link.height), cornerRadius: link.height / 2)
            let right = Path(roundedRect: CGRect(x: 44 * u, y: 14 * u, width: link.width, height: link.height), cornerRadius: link.height / 2)
            ctx.stroke(right, with: .color(.white.opacity(0.55)), lineWidth: lw)
            ctx.stroke(left, with: .color(.white), lineWidth: lw)
            // Re-draw the right link over the lower crossing so they interlock.
            var clip = ctx
            clip.clip(to: Path(CGRect(x: 44 * u, y: 27 * u, width: 14 * u, height: 20 * u)))
            clip.stroke(right, with: .color(.white.opacity(0.55)), lineWidth: lw)
            for (i, r) in [5.5, 4.5, 3.6].enumerated() {
                let y = (54 + Double(i) * 15) * u
                ctx.fill(Path(ellipseIn: CGRect(x: 50 * u - r * u, y: y - r * u, width: 2 * r * u, height: 2 * r * u)), with: .color(.white.opacity(1 - Double(i) * 0.3)))
            }
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

import SwiftUI

/// The new Tabline mark: 13 pixels stepping down a 17 x 11 grid, as in the redesign.
struct LogoMark: View {
    /// Width in points; height follows the 17:11 grid.
    var size: CGFloat = 34
    var color: Color = T.text

    static let cells: [(Int, Int)] = [(0, 0), (2, 2), (4, 2), (6, 4), (8, 4), (10, 6), (12, 6), (14, 8), (4, 0), (8, 2), (12, 4), (10, 8), (6, 6)]

    var body: some View {
        Canvas { ctx, s in
            let u = s.width / 17
            for (x, y) in Self.cells {
                ctx.fill(Path(CGRect(x: CGFloat(x) * u, y: CGFloat(y) * u, width: 2 * u, height: 2 * u)), with: .color(color))
            }
        }
        .frame(width: size, height: size * 11 / 17)
        .accessibilityHidden(true)
    }
}

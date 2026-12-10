import { MotionConfig } from 'motion/react'
import { PreviewDatabaseProvider } from '../../database'
import { StoreProvider } from '../../store'
import { Shell } from '../../shell'
import Dashboard from '../Dashboard'

/** Uses the real dashboard and shell in an isolated iframe with sample records. */
export default function DashboardPreview() {
  return (
    <MotionConfig reducedMotion="always">
      <PreviewDatabaseProvider>
        <StoreProvider preview>
          <Shell><Dashboard /></Shell>
        </StoreProvider>
      </PreviewDatabaseProvider>
    </MotionConfig>
  )
}

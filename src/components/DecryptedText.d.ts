import type { HTMLMotionProps } from 'motion/react'

export interface DecryptedTextProps extends Omit<HTMLMotionProps<'span'>, 'children'> {
  text: string
  speed?: number
  maxIterations?: number
  sequential?: boolean
  revealDirection?: 'start' | 'end' | 'center' | 'random'
  useOriginalCharsOnly?: boolean
  characters?: string
  className?: string
  parentClassName?: string
  encryptedClassName?: string
  wordClassName?: string | ((word: string) => string)
  animateOn?: 'view' | 'hover' | 'inViewHover' | 'click'
  clickMode?: 'once' | 'toggle'
  effect?: 'scramble' | 'flip' | 'fade'
  scrambleColor?: string
  loop?: boolean
  loopDelay?: number
  hoverRadius?: number
}

export default function DecryptedText(props: DecryptedTextProps): React.JSX.Element

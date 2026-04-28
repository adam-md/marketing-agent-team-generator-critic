/**
 * ErrorBoundary — wraps new Phase 2/3 components only.
 * Existing pages are never wrapped, so a crash in new code
 * cannot destabilise the existing SPA.
 */
import React, { Component, ErrorInfo, ReactNode } from 'react'

interface Props {
  children: ReactNode
  fallbackLabel?: string
}
interface State {
  hasError: boolean
  message: string
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info)
  }

  reset = () => this.setState({ hasError: false, message: '' })

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center h-full min-h-[300px] gap-4 text-center p-8">
          <div className="w-14 h-14 rounded-full bg-red-100 flex items-center justify-center text-red-500 text-2xl">⚠</div>
          <h2 className="text-lg font-bold text-gray-800">
            {this.props.fallbackLabel || 'Something went wrong'}
          </h2>
          <p className="text-sm text-gray-500 max-w-xs">{this.state.message}</p>
          <button
            onClick={this.reset}
            className="mt-2 px-5 py-2 text-sm font-semibold bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors"
          >
            Try again
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

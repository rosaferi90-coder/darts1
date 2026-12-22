import React from 'react';
import { View, Text, Pressable } from 'react-native';

type State = { hasError: boolean; message: string };

export class ErrorBoundary extends React.Component<{ children: React.ReactNode; resetKey?: string | number }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: unknown): State {
    return { hasError: true, message: error instanceof Error ? error.message : String(error) };
  }

  componentDidUpdate(prevProps: { resetKey?: string | number }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, message: '' });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <View style={{ padding: 16, gap: 8 }}>
          <Text style={{ fontWeight: '700' }}>Megjelenítési hiba történt</Text>
          <Text>{this.state.message}</Text>
          <Pressable onPress={() => this.setState({ hasError: false, message: '' })}>
            <Text>Újrapróbálás</Text>
          </Pressable>
        </View>
      );
    }
    return this.props.children;
  }
}

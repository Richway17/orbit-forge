import { xcss } from '@forge/react';

export const pageStyle = xcss({
  padding: 'space.0',
});

export const headerStyle = xcss({
  backgroundColor: 'color.background.neutral.bold',
  padding: 'space.400',
  borderRadius: 'radius.medium',
});

export const cardStyle = xcss({
  backgroundColor: 'elevation.surface.raised',
  padding: 'space.300',
  borderColor: 'color.border',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderRadius: 'radius.medium',
});

export const sectionShell = xcss({
  backgroundColor: 'elevation.surface',
  padding: 'space.300',
  borderColor: 'color.border',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderRadius: 'radius.medium',
});

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { BilletReclamation } from './Billet.js';

describe('BilletReclamation', () => {
  it('dit à qui l’on réclame la manche « X attend votre proposition », avec le compte à rebours', () => {
    const deadline = Date.now() + 60_000;
    render(
      <BilletReclamation reclamation={{ etat: 'contre-moi', par: 0, deadline }} foeName="Tom" offset={0} />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Tom attend votre proposition');
    expect(screen.getByRole('timer')).toHaveTextContent(/^(1:00|0:59)$/);
  });

  it('tend le billet quand on peut réclamer', () => {
    render(<BilletReclamation reclamation={{ etat: 'possible' }} foeName="Margot" offset={0} />);
    expect(screen.getByRole('status')).toHaveTextContent('Billet de réclamation');
  });

  it('ne montre rien tant qu’il n’y a rien à réclamer', () => {
    const { container } = render(
      <BilletReclamation reclamation={{ etat: 'bientot', at: Date.now() + 10_000 }} foeName="Margot" offset={0} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

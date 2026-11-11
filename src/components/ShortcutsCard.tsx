import { Keyboard } from '@phosphor-icons/react';
import { SHORTCUT_GROUPS } from '../constants/shortcuts';

// Static legend of the keyboard shortcuts (spec 21). Mounted only in Keys.
function ShortcutsCard() {
  return (
    <div className="card module-shortcuts">
      <div className="shortcuts-card">
        <div className="cal-header">
          <div className="cal-title">
            <Keyboard />
            <span>Keyboard shortcuts</span>
          </div>
        </div>

        <div className="shortcuts-body">
          <div className="shortcuts-groups">
            {SHORTCUT_GROUPS.map((group) => (
              <section key={group.title} className="shortcuts-group">
                <h3 className="shortcuts-group-title">{group.title}</h3>
                <dl className="shortcuts-list">
                  {group.items.map((item) => (
                    <div key={item.action} className="shortcuts-row">
                      <dt className="shortcuts-action">{item.action}</dt>
                      <dd className="shortcuts-keys">
                        {item.keys.map((key) => (
                          <kbd key={key}>{key}</kbd>
                        ))}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default ShortcutsCard;

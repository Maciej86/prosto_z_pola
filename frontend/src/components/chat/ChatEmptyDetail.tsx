import { Mail } from 'lucide-react';
import classes from './Chat.module.css';

/** Placeholder prawej kolumny (desktop), gdy nie wybrano rozmowy. */
export const ChatEmptyDetail = ({ text }: { text: string }) => (
  <div className={`${classes.panel} ${classes.thread}`}>
    <div className={classes.threadEmpty}>
      <Mail className={classes.emptyMark} size={40} strokeWidth={1.5} aria-hidden />
      <span>{text}</span>
    </div>
  </div>
);

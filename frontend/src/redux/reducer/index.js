import { combineReducers } from 'redux';
import ChatReducer from './Chat';
import Theme from './Theme';

const reducers = combineReducers({
    theme: Theme,
    chatReducer: ChatReducer,
});

export default reducers;
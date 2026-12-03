import { lgui } from 'lgui';
import { MainView } from './modules/main/MainView';
import { mainController } from './modules/main/MainController';
import { createProgressService } from './modules/progress/LumioService';

export default lgui.app({
  backend: 'h5',
  services: { progress: () => createProgressService(null) },
  async start() {
    await lgui.ui.open(MainView);
    await mainController.init();
  },
});
